"use client";

import { useFormFields } from "@payloadcms/ui";

/**
 * En tête de l'onglet Brief (17/12/2026) : le brief lu comme une annonce, en une phrase — à qui l'on parle, ce qui
 * les gêne, ce qu'on promet, ce qu'on offre, où l'on envoie. Il suit la saisie : ce que lisent les agents se voit d'un
 * coup d'œil, et ce qui manque aussi.
 */

const clean = (v: unknown) =>
  String(v ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.;]+$/, "");

export function BriefSummary() {
  const get = useFormFields(([fields]) => ({
    audience: clean(fields["brief.audience"]?.value),
    pain: clean(fields["brief.pain"]?.value),
    promise: clean(fields["brief.promise"]?.value),
    offer: clean(fields["brief.offer"]?.value),
    landingUrl: clean(fields["brief.landingUrl"]?.value),
    proofs: Array.isArray(fields["brief.proofs"]?.value) ? (fields["brief.proofs"]?.value as unknown[]).length : 0,
  }));
  const parts: { key: string; label: string; value: string }[] = [
    { key: "audience", label: "À qui", value: get.audience },
    { key: "pain", label: "Ce qui les gêne", value: get.pain },
    { key: "promise", label: "Ce qu'on promet", value: get.promise },
    { key: "offer", label: "Ce qu'on offre", value: get.offer },
  ];
  const missing = parts.filter((p) => !p.value).map((p) => p.label.toLowerCase());
  let host = "";
  try {
    host = get.landingUrl ? new URL(get.landingUrl).host + new URL(get.landingUrl).pathname.replace(/\/$/, "") : "";
  } catch {
    host = get.landingUrl;
  }

  return (
    <section className="ads-brief-sum" aria-label="Le brief en une phrase">
      <span className="ads-brief-sum__eyebrow">Le brief, en une phrase</span>
      <p className="ads-brief-sum__text">
        Pour <b>{get.audience || "…"}</b>, qui vivent <b>{get.pain || "…"}</b>, TIM promet <b>{get.promise || "…"}</b>. L&apos;offre : <b>{get.offer || "…"}</b>
        {host ? (
          <>
            , sur <b>{host}</b>
          </>
        ) : null}
        .
      </p>
      <div className="ads-brief-sum__meta">
        <span className={`ads-brief-sum__chip${get.proofs ? " is-ok" : ""}`}>{get.proofs ? `${get.proofs} preuve${get.proofs > 1 ? "s" : ""} autorisée${get.proofs > 1 ? "s" : ""}` : "Aucune preuve autorisée"}</span>
        {missing.length > 0 ? <span className="ads-brief-sum__chip is-warn">À compléter : {missing.join(", ")}</span> : <span className="ads-brief-sum__chip is-ok">Brief complet</span>}
      </div>
    </section>
  );
}

export default BriefSummary;
