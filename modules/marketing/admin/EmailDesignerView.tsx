import type { AdminViewServerProps } from "payload";

import { DefaultTemplate } from "@payloadcms/next/templates";

import { hasAdminRole } from "@/core/access";
import EmailDesigner from "@/modules/marketing/admin/EmailDesigner";
import { DESIGN_PRESETS } from "@/modules/marketing/lib/email-design/presets";
import { normalizeDesign } from "@/modules/marketing/lib/email-design/types";

/**
 * L'éditeur de designs d'e-mail (/admin/emails-de-masse/design, 03/12/2026).
 * `?id=` ouvre un design enregistré ; `?depart=` part d'un design fourni
 * (« messages », « vierge » par défaut). Réservé aux administrateurs.
 */
export default async function EmailDesignerView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req } = initPageResult;
  const { payload, user } = req;
  const q = (searchParams ?? {}) as Record<string, string | string[] | undefined>;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const id = one(q.id);

  let initial: { id: string | null; name: string; subject: string; preheader: string; design: ReturnType<typeof normalizeDesign> } | null = null;
  if (hasAdminRole(user)) {
    const doc = id
      ? ((await payload.findByID({ collection: "email-designs", id, depth: 0, overrideAccess: true }).catch(() => null)) as {
          id: number | string;
          name?: string;
          subject?: string;
          preheader?: string;
          design?: unknown;
        } | null)
      : null;
    if (doc) {
      initial = { id: String(doc.id), name: doc.name ?? "", subject: doc.subject ?? "", preheader: doc.preheader ?? "", design: normalizeDesign(doc.design) };
    } else {
      const preset = DESIGN_PRESETS.find((p) => p.key === one(q.depart)) ?? DESIGN_PRESETS[0];
      initial = { id: null, name: preset.key === "vierge" ? "" : preset.label, subject: preset.subject, preheader: preset.preheader, design: preset.design() };
    }
  }

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={payload}
      permissions={initPageResult.permissions}
      searchParams={searchParams}
      user={user ?? undefined}
      visibleEntities={initPageResult.visibleEntities}
    >
      {initial ? (
        <EmailDesigner
          initial={initial}
          presets={DESIGN_PRESETS.map((p) => ({ key: p.key, label: p.label, subject: p.subject, preheader: p.preheader, design: p.design() }))}
        />
      ) : (
        <p style={{ padding: "2rem" }}>Cet écran est réservé aux administrateurs.</p>
      )}
    </DefaultTemplate>
  );
}
