import { SITE_URL, teamParagraph, teamShell, type TeamAudience } from "@/core/lib/email-template";

/**
 * E-mail « Mot de passe oublié » du back-office (16/12/2026).
 *
 * Avant : le message par défaut de Payload — une phrase et une adresse brute,
 * sans habillage. Il part vers l'équipe et les partenaires, jamais vers un
 * client : il prend donc la charte ÉQUIPE (teamShell), comme les alertes.
 *
 * Pur : l'adresse de réinitialisation est fabriquée ici à partir du jeton, sur
 * le même chemin que Payload (`/admin/reset/<jeton>`).
 */
export function resetPasswordUrl(token: string, origin: string = SITE_URL): string {
  return `${origin.replace(/\/$/, "")}/admin/reset/${encodeURIComponent(token)}`;
}

export function buildResetPasswordEmail(args: {
  token: string;
  firstName?: string | null;
  email?: string | null;
  audience?: TeamAudience;
  origin?: string;
}): { subject: string; html: string } {
  const url = resetPasswordUrl(args.token, args.origin);
  const hello = args.firstName?.trim() ? `Bonjour ${args.firstName.trim()},` : "Bonjour,";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return {
    subject: "Réinitialiser votre mot de passe",
    html: teamShell({
      audience: args.audience ?? "tim",
      kicker: "Compte · Sécurité",
      heading: "Choisissez un nouveau mot de passe",
      preheader: "Le lien est valable une heure.",
      bodyHtml:
        teamParagraph(esc(hello)) +
        teamParagraph("Une demande de réinitialisation du mot de passe a été faite pour votre compte. Le lien ci-dessous est valable <strong>une heure</strong>.") +
        teamParagraph("Si vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message : votre mot de passe reste inchangé."),
      cta: { label: "Choisir un nouveau mot de passe", url },
      recipientEmail: args.email ?? undefined,
    }),
  };
}
