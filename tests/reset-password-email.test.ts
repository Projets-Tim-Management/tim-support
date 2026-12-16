import { describe, expect, it } from "vitest";

import { buildResetPasswordEmail, resetPasswordUrl } from "@/core/lib/reset-password-email";

describe("e-mail « Mot de passe oublié »", () => {
  it("fabrique le lien de réinitialisation de Payload", () => {
    expect(resetPasswordUrl("abc123", "https://support.tim-management.co/")).toBe("https://support.tim-management.co/admin/reset/abc123");
  });

  it("habille le message en charte équipe, avec le bouton et le prénom échappé", () => {
    const m = buildResetPasswordEmail({ token: "tok", firstName: "Jean <b>", email: "jean@exemple.fr", audience: "partenaire", origin: "https://x.fr" });
    expect(m.subject).toBe("Réinitialiser votre mot de passe");
    expect(m.html).toContain('href="https://x.fr/admin/reset/tok"');
    expect(m.html).toContain("Espace partenaire");
    expect(m.html).toContain("Bonjour Jean &lt;b&gt;,");
    expect(m.html).not.toContain("<b>,");
  });
});
