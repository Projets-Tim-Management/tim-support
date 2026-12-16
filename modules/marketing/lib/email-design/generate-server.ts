import Anthropic from "@anthropic-ai/sdk";
import { betaJSONSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import type { Payload } from "payload";

import { claudeCostUsd, claudeMaxCostUsd, estimateTokens, usdToEur, type Usage } from "@/core/lib/ai-pricing";
import { trackApi } from "@/core/lib/api-health";
import type { AdSpendKind } from "@/modules/ads/collections/AdAiUsage";
import { assertAdsBudget, recordAdsUsage } from "@/modules/ads/lib/spend";

import { COLORS, DEFAULT_THEME, TINTS, newBlock, normalizeDesign, type Block, type Design } from "./types";

/**
 * « Générer avec Claude » (03/12/2026) : à partir d'un texte ou d'une idée,
 * Claude compose un design entier avec les blocs de l'éditeur — accroche,
 * titres, tuiles, cartes, étapes, bandeau… —, que l'on ajuste ensuite à la main.
 *
 * Même façon de faire que « Rédiger avec Claude » des fiches : sortie
 * structurée (un format de bloc commun, voir SCHEMA), fiches du site en cache,
 * coût renvoyé à l'écran.
 * Rien n'est enregistré ici : le design revient dans l'éditeur.
 *
 * Les liens ne s'inventent pas : Claude ne cite que les fiches du site support
 * qu'on lui donne, ou les adresses écrites dans la demande. Pas d'image : on
 * les ajoute soi-même, depuis la médiathèque.
 */

const DESIGN_MODEL = "claude-sonnet-5-5" as const;
const SUPPORT = "https://support.tim-management.co";

export class DesignWriterError extends Error {}

const str = { type: "string" } as const;
const GENERATED_TYPES = ["header", "hero", "heading", "text", "button", "tiles", "cards", "steps", "chat", "cta", "divider", "signature"] as const;

/**
 * UN format de bloc commun, et non un schéma par type : douze schémas imbriqués
 * dépassaient la taille de grammaire qu'accepte la sortie structurée (« compiled
 * grammar is too large », 03/12/2026). Chaque champ a un sens par type, décrit
 * dans les consignes ; `toBlock` le range ensuite dans le vrai bloc.
 */
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "subject", "preheader", "accent", "blocks"],
  properties: {
    name: str,
    subject: str,
    preheader: str,
    accent: str,
    blocks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "pill", "title", "text", "buttonLabel", "buttonUrl", "tint", "items"],
        properties: {
          type: { type: "string", enum: [...GENERATED_TYPES] },
          pill: str,
          title: str,
          text: str,
          buttonLabel: str,
          buttonUrl: str,
          tint: str,
          items: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["icon", "title", "text", "url", "color", "mine"],
              properties: { icon: str, title: str, text: str, url: str, color: str, mine: { type: "boolean" } },
            },
          },
        },
      },
    },
  },
} as const;

type GenItem = { icon: string; title: string; text: string; url: string; color: string; mine: boolean };
type GenBlock = { type: (typeof GENERATED_TYPES)[number]; pill: string; title: string; text: string; buttonLabel: string; buttonUrl: string; tint: string; items: GenItem[] };
type Generated = { name: string; subject: string; preheader: string; accent: string; blocks: GenBlock[] };

/** Les couleurs que Claude peut choisir : tirées de la palette de l'éditeur, charte V2 (sans blanc, nuit ni ardoise, peu parlants). */
const PASTELS = TINTS.map((t) => t.value).filter((v) => v !== "#ffffff");
const VIVIDS = COLORS.map((c) => c.value).filter((v) => v !== "#0a1230" && v !== "#555c78");
/** La couleur proposée si elle est permise ; sinon une couleur de la palette, différente d'un élément à l'autre. */
const pick = (allowed: string[]) => (v: string, i: number) => (allowed.includes(v?.toLowerCase()) ? v.toLowerCase() : allowed[i % allowed.length]);
const tintOr = pick(PASTELS);
const colorOr = pick(VIVIDS);

/** Le format commun → le vrai bloc de l'éditeur, réglages par défaut compris. Pur (testé). */
export function toBlock(g: GenBlock): Block {
  const base = newBlock(g.type);
  const items = g.items ?? [];
  switch (base.type) {
    case "header":
      return { ...base, note: g.text || g.title };
    case "hero":
      return { ...base, tint: tintOr(g.tint, 0), pill: g.pill, title: g.title, text: g.text, buttonLabel: g.buttonLabel, buttonUrl: g.buttonUrl };
    case "heading":
      return { ...base, eyebrow: g.pill, title: g.title };
    case "text":
      return { ...base, text: g.text };
    case "button":
      return { ...base, label: g.buttonLabel || g.title, url: g.buttonUrl };
    case "tiles":
      return { ...base, tiles: items.slice(0, 3).map((x, i) => ({ icon: x.icon || "✓", title: x.title, text: x.text, color: tintOr(x.color, i) })) };
    case "cards":
      return {
        ...base,
        cards: items.slice(0, 2).map((x, i) => ({
          tag: [x.icon, x.title].filter(Boolean).join(" "),
          color: colorOr(x.color, i),
          tint: PASTELS[i % PASTELS.length],
          items: x.text.split("\n").map((t) => t.replace(/^[-•]\s*/, "").trim()).filter(Boolean).map((text) => ({ text })),
          linkLabel: x.url ? "En savoir plus" : "",
          linkUrl: x.url,
        })),
      };
    case "steps":
      return { ...base, steps: items.slice(0, 4).map((x) => x.title || x.text) };
    case "chat":
      return { ...base, title: g.title, subtitle: g.text, icon: g.pill || "💬", messages: items.slice(0, 6).map((x) => ({ who: x.mine ? "" : x.title, text: x.text, mine: x.mine, file: x.url })) };
    case "cta":
      return { ...base, title: g.title, text: g.text, buttonLabel: g.buttonLabel, buttonUrl: g.buttonUrl };
    case "divider":
      return { ...base, line: true };
    case "signature":
      return { ...base, text: g.text || base.text };
    default:
      // « image » : jamais générée (les images s'ajoutent depuis la médiathèque).
      return base;
  }
}

const SYSTEM = `Tu composes des e-mails marketing pour TIM Management, logiciel de gestion de chantier pour le BTP (pointage, planning, suivi de chantier, application mobile pour le terrain et version web pour le bureau). Les lecteurs sont des dirigeants, conducteurs de travaux et chefs de chantier d'entreprises du bâtiment.

Tu réponds par un design : une suite de blocs de l'éditeur, dans l'ordre de lecture. Style moderne et sobre (Pennylane, Shine, PayFit) : peu de texte, des phrases courtes, un seul message principal.

Chaque bloc a les mêmes champs ; laisse vides ("" ou []) ceux qui ne servent pas à son type :
- header : text = la mention à droite du logo.
- hero : tint = fond pastel, pill = pastille, title = grand titre, text = une phrase, buttonLabel / buttonUrl = le bouton.
- heading : pill = le sur-titre, title = le titre.
- text : text = le texte.
- button : buttonLabel / buttonUrl.
- tiles : items = 3 atouts (icon = un emoji, title, text, color = un pastel).
- cards : items = 2 cartes (icon = un emoji, title = l'étiquette courte, text = 2 à 4 points séparés par des retours à la ligne, url = lien « En savoir plus » ou "", color = une couleur vive).
- steps : items = 3 étapes (title = l'étape).
- chat : title = nom de la conversation, text = sous-titre (« 6 membres »), pill = un emoji ; items = les messages (title = « Prénom · Métier », text = le message, mine = true pour le message envoyé par l'équipe du bureau, url = nom d'une pièce jointe ou "").
- cta : title, text, buttonLabel, buttonUrl.
- divider : rien.
- signature : text.

Composition habituelle (à adapter au sujet, sans tout mettre à chaque fois) :
1. « header » : la mention à droite du logo, courte (ex. « Nouveauté · Décembre »).
2. « hero » : pastille courte avec un emoji, grand titre de 4 à 8 mots (un retour à la ligne \\n pour le couper en deux), une phrase, un bouton.
3. Un ou deux « heading » (sur-titre d'un mot ou deux en capitales implicites, titre de 3 à 7 mots), chacun suivi d'un bloc qui illustre : « tiles » (3 atouts, titre de 2 à 4 mots, une ligne courte), « cards » (2 cartes, 2 à 4 points chacune), « steps » (3 étapes de 3 à 6 mots) ou « chat » (une conversation fictive qui montre l'usage, prénoms courants, 2 ou 3 messages).
4. « cta » : une question courte et un bouton.
5. « signature » : « Une question ? Répondez à cet e-mail.\\n**L'équipe TIM Management** » sauf indication contraire.
Un bloc « text » sert pour un message plus personnel (« Bonjour {{prenom}}, ») ou une précision ; reste bref.

Règles :
- Français, vouvoiement, ton direct et chaleureux. La marque s'écrit toujours « TIM Management ».
- N'invente ni chiffre, ni témoignage, ni client, ni promesse de résultat, ni prix, ni date. Utilise ce que la demande donne.
- Liens : uniquement les fiches du site support listées ci-dessous (adresse complète) ou les adresses écrites dans la demande. À défaut, ${SUPPORT}. Jamais d'adresse inventée.
- Textes : **gras** permis avec parcimonie ; {{prenom}} pour le prénom du destinataire. Dans un texte, sépare les paragraphes par une ligne vide (\\n\\n), y compris après « Bonjour {{prenom}}, ».
- Pastilles : un emoji, une espace, puis le mot (« 💬 Nouveau »), jamais collés.
- Pastels permis (tint, color des tuiles) : ${PASTELS.join(", ")}. Couleurs vives permises (color des cartes, accent) : ${VIVIDS.join(", ")}. Varie d'une tuile ou d'une carte à l'autre.
- accent : la couleur d'accent de l'e-mail, cobalt (#1f4fe0) sauf raison contraire : c'est la couleur de ce qui se clique. Le rouge (#e0303d) ponctue (coches, numéros), il ne sert jamais de couleur de bouton.
- name : le nom du design pour la liste (3 à 6 mots). subject : l'objet de l'e-mail, 40 à 60 caractères. preheader : une phrase de 60 à 100 caractères qui complète l'objet.`;

/** Les fiches publiées du site support, pour des liens vrais (titre — adresse). */
async function supportPages(payload: Payload): Promise<string> {
  const res = await payload
    .find({ collection: "features", where: { _status: { equals: "published" } }, limit: 400, depth: 0, overrideAccess: true, select: { title: true, slug: true } })
    .catch(() => null);
  return (res?.docs ?? [])
    .filter((d) => d.slug)
    .map((d) => `- ${d.title} — ${SUPPORT}/features/${d.slug}`)
    .join("\n");
}

const MAX_TOKENS = 8000;

/**
 * `spend` : un agent de l'équipe IA qui compose (Malo, lettre des nouveautés) —
 * l'appel passe le contrôle de budget de son équipe (et sa pause), puis s'inscrit
 * à sa dépense, comme tous les travaux des agents.
 */
export async function generateDesign(
  payload: Payload,
  brief: string,
  opts: { spend?: { kind: AdSpendKind; detail: string; now?: Date } } = {},
): Promise<{ name: string; subject: string; preheader: string; design: Design; costEur: number }> {
  const pages = await supportPages(payload);
  const user = `Compose l'e-mail à partir de cette demande :\n\n${brief}`;
  if (opts.spend) {
    const maxEur = usdToEur(claudeMaxCostUsd(DESIGN_MODEL, estimateTokens(SYSTEM, pages, user), MAX_TOKENS));
    await assertAdsBudget(payload, opts.spend.kind, maxEur, opts.spend.now);
  }
  const client = new Anthropic({ timeout: 100_000, maxRetries: 0 });
  const res = await trackApi(
    "anthropic",
    () =>
      client.beta.messages.parse({
        model: DESIGN_MODEL,
        max_tokens: MAX_TOKENS,
        system: [
          { type: "text", text: SYSTEM },
          { type: "text", text: `Fiches du site support (pour les liens) :\n${pages || "(aucune)"}`, cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content: [{ type: "text", text: user }] }],
        output_config: { effort: "low", format: betaJSONSchemaOutputFormat(SCHEMA as never) },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      }),
    payload,
  );
  const usage: Usage = {
    input: res.usage.input_tokens,
    output: res.usage.output_tokens,
    cacheRead: res.usage.cache_read_input_tokens ?? 0,
    cacheWrite: res.usage.cache_creation_input_tokens ?? 0,
  };
  const usd = claudeCostUsd(DESIGN_MODEL, usage);
  if (opts.spend) await recordAdsUsage(payload, { kind: opts.spend.kind, provider: "anthropic", model: DESIGN_MODEL, usd, detail: opts.spend.detail, usage });
  if (res.stop_reason === "refusal") throw new DesignWriterError("Claude a décliné cette demande : reformulez-la.");
  if (res.stop_reason === "max_tokens") throw new DesignWriterError("Réponse tronquée : raccourcissez la demande.");
  const out = res.parsed_output as Generated | null;
  if (!out?.blocks?.length) throw new DesignWriterError("Réponse illisible : relancez la génération.");

  // Chaque bloc reçoit d'abord ses réglages par défaut (logo, alignements…), puis ce que Claude a écrit.
  const design = normalizeDesign({
    theme: { ...DEFAULT_THEME, accent: colorOr(out.accent, 0) },
    blocks: out.blocks.filter((b) => GENERATED_TYPES.includes(b.type)).map(toBlock),
  });
  return { name: out.name.trim(), subject: out.subject.trim(), preheader: out.preheader.trim(), design, costEur: usdToEur(usd) };
}
