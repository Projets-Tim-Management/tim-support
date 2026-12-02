import { NextResponse } from "next/server";

import { hasAdminRole, partnerIdOf } from "@/core/access";
import { unsubscribeHeaders } from "@/core/lib/email-suppression";
import { payloadClient } from "@/core/payload-client";
import { formatFrom, parseRecipients, type MassEmailTemplate } from "@/modules/marketing/lib/mass-email";
import { batchesNeeded, GMAIL_CLIP_BYTES, htmlBytes } from "@/modules/marketing/lib/mass-email-pacing";
import { buildCampaignEmail, loadDesign, runCampaignBatch, type CampaignMessage } from "@/modules/marketing/lib/mass-email-queue";
import { availableSenders, massEmailContext, pickSender, signatureForSender } from "@/modules/marketing/lib/mass-email-server";
import { syncSuppressionsFromBrevo } from "@/modules/marketing/lib/suppression-sync";

/**
 * E-mail de masse (écran Marketing → E-mail de masse, /admin/emails-de-masse).
 *
 * GET                                    → modèles, expéditeur, signature
 * POST { action: "save", name, … }       → enregistre le message comme modèle
 * POST { action: "delete", key }         → supprime un modèle enregistré
 * POST { action: "preview", … }          → le message tel qu'il partira (1er destinataire)
 * POST { action: "test", … }             → l'envoie à soi seul
 * POST { action: "send", recipients, … } → UN e-mail par adresse
 *
 * UN e-mail par adresse, jamais de copie ni de copie cachée : chaque
 * destinataire reçoit un message qui n'est adressé qu'à lui, et ne voit pas à
 * qui d'autre on a écrit. Même règle que l'annonce des développements
 * (api/dev/announce).
 *
 * Admin seul. L'envoi est un geste fait depuis l'écran, après relecture de
 * l'aperçu.
 */

/**
 * Cinq minutes, le maximum de Vercel : le premier lot d'une campagne part dans
 * cette requête (voir lib/mass-email-queue.ts, qui s'arrête bien avant), les
 * suivants au réveil.
 */
export const maxDuration = 300;

/** Une campagne part par lots, au rythme du réveil (mass-email-pacing.ts) : la limite n'est plus la durée d'une requête. */
const MAX_RECIPIENTS = 2000;

type Body = {
  action?: string;
  /** Suppression : la clé du modèle (`saved-<id>`). */
  key?: string;
  /** Nom du modèle de départ, gardé avec la campagne. */
  templateLabel?: string;
  name?: string;
  /** Adresse d'expédition choisie à l'écran — revérifiée ici. */
  from?: string;
  /** Nom affiché pour cet envoi ; vide = celui de l'expéditeur chez Brevo. */
  fromName?: string;
  /** `false` : envoyer sans signature. */
  signature?: boolean;
  subject?: string;
  body?: string;
  closing?: string;
  preheader?: string;
  recipients?: string;
  /** Un design sur mesure : ses blocs remplacent le texte et la signature (03/12/2026). */
  designId?: string;
};


async function guard(req: Request) {
  const payload = await payloadClient();
  const { user } = await payload.auth({ headers: req.headers });
  if (!user || !hasAdminRole(user)) return { payload, user: null };
  return { payload, user: user as { email?: string | null; partner?: unknown } };
}

export async function GET(req: Request) {
  const { payload, user } = await guard(req);
  if (!user) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(await massEmailContext(payload, user));
}

export async function POST(req: Request) {
  const { payload, user } = await guard(req);
  if (!user) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let body: Body = {};
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Requête illisible." }, { status: 400 });
  }
  const message = {
    subject: (body.subject ?? "").trim().slice(0, 200),
    body: (body.body ?? "").trim().slice(0, 10000),
    closing: (body.closing ?? "").trim().slice(0, 120),
    preheader: (body.preheader ?? "").trim().slice(0, 200) || undefined,
  };
  const { valid, invalid } = parseRecipients(body.recipients ?? "");

  // Un design sur mesure : relu en base à chaque geste (ce qui part est ce qui est enregistré), puis figé dans la campagne.
  const design = await loadDesign(payload, body.designId);
  if (design) message.preheader = design.preheader?.trim() || undefined;
  if (body.designId && !design) return NextResponse.json({ error: "Ce design n'existe plus." }, { status: 404 });
  if (design && !design.design.blocks.length) return NextResponse.json({ error: "Ce design est vide : ajoutez-lui des blocs." }, { status: 400 });
  // Signature de l'EXPÉDITEUR choisi (voir signatureForSender) ; retirée si la case est décochée,
  // et inutile pour un design (il porte sa propre signature) : on ne la lit alors pas.
  const signature =
    design || body.signature === false ? { html: "", text: "" } : await signatureForSender(payload, body.from ?? user.email, user);
  const content = { ...message, designId: body.designId ?? null, design: design?.design ?? null, signature };
  const build = (firstName: string | null, to: string | null) => buildCampaignEmail(content, design?.design ?? null, firstName, to);
  /**
   * Enregistrer comme modèle : dans « Modèles d'e-mail », à SON nom (portée
   * partenaire) — il le retrouve ici et dans le composeur de ses opportunités,
   * sans l'imposer aux autres partenaires.
   */
  /**
   * Supprimer un modèle ENREGISTRÉ (les modèles fournis par le code ne se
   * suppriment pas). Les siens, et ceux de TIM — l'écran prévient qu'un modèle
   * TIM disparaît aussi du composeur des opportunités.
   */
  if (body.action === "delete") {
    const id = /^saved-(.+)$/.exec(body.key ?? "")?.[1];
    if (!id) return NextResponse.json({ error: "Ce modèle ne peut pas être supprimé." }, { status: 400 });
    const doc = (await payload
      .findByID({ collection: "email-templates", id, depth: 0, overrideAccess: true })
      .catch(() => null)) as { scope?: string; partner?: unknown } | null;
    if (!doc) return NextResponse.json({ ok: true });
    const own = String(partnerIdOf({ partner: doc.partner }) ?? "") === String(partnerIdOf(user) ?? "-");
    if (doc.scope !== "tim" && !own) {
      return NextResponse.json({ error: "Ce modèle appartient à un autre partenaire." }, { status: 403 });
    }
    await payload.delete({ collection: "email-templates", id, overrideAccess: true });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "save") {
    const name = (body.name ?? "").trim().slice(0, 120);
    const partnerId = partnerIdOf(user);
    if (!name) return NextResponse.json({ error: "Donnez un nom au modèle." }, { status: 400 });
    if (!message.subject || !message.body) {
      return NextResponse.json({ error: "L'objet et le message sont obligatoires." }, { status: 400 });
    }
    if (partnerId == null) {
      return NextResponse.json({ error: "Votre compte n'est relié à aucune fiche partenaire." }, { status: 409 });
    }
    const doc = await payload.create({
      collection: "email-templates",
      data: { name, subject: message.subject, body: message.body, scope: "partenaire", partner: partnerId } as never,
      overrideAccess: true,
    });
    const template: MassEmailTemplate = {
      key: `saved-${doc.id}`,
      label: name,
      description: "Votre modèle enregistré",
      subject: message.subject,
      body: message.body,
      closing: message.closing || "Bien cordialement,",
    };
    return NextResponse.json({ ok: true, template });
  }

  if (body.action === "preview") {
    const mail = build(valid[0]?.firstName ?? null, valid[0]?.email ?? null);
    // Au-delà, Gmail tronque l'e-mail et masque son pied (donc la désinscription) : on prévient avant l'envoi.
    const bytes = htmlBytes(mail.html);
    return NextResponse.json({ subject: mail.subject, html: mail.html, sizeKb: Math.round(bytes / 1024), clipped: bytes > GMAIL_CLIP_BYTES });
  }

  if (!message.subject || (!message.body && !design)) {
    return NextResponse.json({ error: "L'objet et le message sont obligatoires." }, { status: 400 });
  }

  const sender = pickSender(await availableSenders(), body.from, user.email);
  if (!sender) {
    return NextResponse.json(
      {
        error:
          "Cette adresse n'est pas utilisable comme expéditeur : elle doit être inscrite chez Brevo, avec un domaine authentifié.",
      },
      { status: 409 },
    );
  }
  const from = formatFrom(sender.email, body.fromName, sender.name);
  const replyTo = sender.email;

  // Test : à soi seul, avec le prénom du premier destinataire s'il y en a un, et un tag à part (les chiffres de la campagne restent justes).
  if (body.action === "test") {
    // Au compte connecté, pas à l'expéditeur : envoyer depuis une adresse
    // partagée ne doit pas faire atterrir le test dans une autre boîte.
    const testTo = (user.email ?? sender.email).trim().toLowerCase();
    try {
      const mail = build(valid[0]?.firstName ?? null, testTo);
      await payload.sendEmail({ to: testTo, from, replyTo, subject: mail.subject, html: mail.html, text: mail.text, headers: { ...unsubscribeHeaders(testTo), "X-Mailin-Tag": "masse-test" } });
      return NextResponse.json({ ok: true, to: testTo });
    } catch (err) {
      payload.logger.error(`[e-mail de masse] test non parti : ${err}`);
      return NextResponse.json({ error: "L'e-mail de test n'a pas pu partir." }, { status: 502 });
    }
  }

  if (body.action !== "send") return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  if (valid.length === 0) return NextResponse.json({ error: "Aucune adresse valide." }, { status: 400 });
  if (valid.length > MAX_RECIPIENTS) {
    return NextResponse.json({ error: `${MAX_RECIPIENTS} destinataires au plus par campagne.` }, { status: 400 });
  }

  // Les désinscriptions faites chez Brevo depuis la reprise du matin : relues avant le premier envoi.
  await syncSuppressionsFromBrevo(payload, { days: 2 }).catch((err) => payload.logger.warn(`[e-mail de masse] reprise des désinscriptions impossible : ${err}`));

  /**
   * La campagne, mise en file : toutes les adresses « en attente », le message
   * figé. Le tag Brevo lui est PROPRE : c'est par lui que Brevo rend ses
   * ouvertures, clics, rejets et plaintes (et l'arrêt automatique les lit).
   */
  const campaignMessage: CampaignMessage = { ...content, from, replyTo };
  const campaign = await payload.create({
    collection: "mass-email-campaigns",
    data: {
      subject: message.subject,
      sentAt: new Date().toISOString(),
      tag: `masse-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      fromEmail: sender.email,
      withSignature: !design && body.signature !== false,
      templateLabel: (body.templateLabel ?? "").slice(0, 120) || undefined,
      sentBy: (user as { id?: number | string }).id as never,
      body: design ? `Design sur mesure : « ${design.name} »` : message.body,
      closing: message.closing,
      status: "envoi",
      message: campaignMessage,
      recipients: valid.map((r) => ({ email: r.email, firstName: r.firstName, status: "pending" })),
    } as never,
    overrideAccess: true,
  });

  // Le premier lot part tout de suite ; les suivants à chaque réveil (toutes les 5 minutes).
  // Un incident sur ce lot n'est pas un échec du lancement : la campagne est en file, le réveil
  // reprend où les envois se sont arrêtés — un second clic, lui, enverrait tout en double.
  const first = await runCampaignBatch(payload, campaign.id).catch(() => null);
  const etaMin = (batchesNeeded(valid.map((r) => r.email)) - 1) * 5;
  payload.logger.info(`[e-mail de masse] « ${message.subject} » lancée par ${sender.email} : ${valid.length} destinataires, ${first?.sent ?? 0} envoyés tout de suite.`);
  return NextResponse.json({ ok: true, invalid, campaignId: campaign.id, total: valid.length, first, etaMin });
}
