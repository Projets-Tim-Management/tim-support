"use client";

import { useConfig, useListQuery } from "@payloadcms/ui";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AD_PLATFORMS } from "@/modules/ads/lib/platforms";

/**
 * Les onglets de régie — Meta Ads, Google Ads, ChatGPT Ads — en tête des pages Publicité (17/12/2026).
 *
 * `RegieTabs` : des liens, pour les écrans serveur (tableau de bord, À valider) qui lisent `?regie=`.
 * `CampaignPlatformTabs` : en tête de la liste des campagnes, filtre la liste elle-même (`where[platform]`).
 */

export const REGIE_TABS = [
  { key: "meta", label: "Meta Ads" },
  { key: "google", label: "Google Ads" },
  { key: "chatgpt", label: "ChatGPT Ads" },
] as const satisfies readonly {
  key: (typeof AD_PLATFORMS)[number]["key"];
  label: string;
}[];

type Tab = { key: string | null; label: string; count?: number | null };

function Tabs({ tabs, active, render }: { tabs: Tab[]; active: string | null; render: (t: Tab, inner: React.ReactNode, cls: string) => React.ReactNode }) {
  return (
    <nav className="ads-regies" aria-label="Régie">
      {tabs.map((t) => {
        const on = t.key === active;
        const inner = (
          <>
            {t.key && <span className={`ads-regies__dot ads-regies__dot--${t.key}`} aria-hidden />}
            {t.label}
            {t.count != null && <span className="ads-regies__count">{t.count}</span>}
          </>
        );
        return <span key={t.key ?? "all"}>{render(t, inner, `ads-regies__tab${on ? " is-on" : ""}`)}</span>;
      })}
    </nav>
  );
}

/** Onglets en liens : `href(key)` construit l'adresse de chaque onglet (null : toutes les régies). */
export function RegieTabs({
  active,
  hrefs,
  counts,
  withAll = true,
}: {
  active: string | null;
  hrefs: Record<string, string>;
  counts?: Record<string, number | null>;
  withAll?: boolean;
}) {
  const tabs: Tab[] = [
    ...(withAll ? [{ key: null, label: "Toutes", count: counts?.all ?? null }] : []),
    ...REGIE_TABS.map((r) => ({
      key: r.key,
      label: r.label,
      count: counts?.[r.key] ?? null,
    })),
  ];
  return (
    <Tabs
      tabs={tabs}
      active={active}
      render={(t, inner, cls) => (
        <Link href={hrefs[t.key ?? "all"]} prefetch={false} className={cls} aria-current={t.key === active ? "page" : undefined}>
          {inner}
        </Link>
      )}
    />
  );
}

/** En tête de la liste des campagnes : chaque onglet filtre la liste sur sa régie, avec le nombre de campagnes. */
export function CampaignPlatformTabs() {
  const {
    config: {
      routes: { api },
    },
  } = useConfig();
  const { query, refineListData } = useListQuery();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    const count = (where: string) =>
      fetch(`${api}/ad-campaigns?limit=0&depth=0${where}`, {
        credentials: "include",
      })
        .then((r) => (r.ok ? r.json() : { totalDocs: 0 }))
        .then((j: { totalDocs?: number }) => j.totalDocs ?? 0);
    Promise.all([count(""), ...REGIE_TABS.map((r) => count(`&where[platform][equals]=${r.key}`))])
      .then(([all, ...rest]) =>
        setCounts({
          all,
          ...Object.fromEntries(REGIE_TABS.map((r, i) => [r.key, rest[i]])),
        }),
      )
      .catch(() => setCounts(null));
  }, [api]);

  const active = ((query?.where ?? {}) as { platform?: { equals?: string } }).platform?.equals ?? null;
  const pick = (key: string | null) =>
    void refineListData({
      where: (key ? { platform: { equals: key } } : {}) as never,
      page: 1,
    });
  const tabs: Tab[] = [
    { key: null, label: "Toutes", count: counts?.all ?? null },
    ...REGIE_TABS.map((r) => ({
      key: r.key,
      label: r.label,
      count: counts?.[r.key] ?? null,
    })),
  ];

  return (
    <Tabs
      tabs={tabs}
      active={active}
      render={(t, inner, cls) => (
        <button type="button" className={cls} aria-pressed={t.key === active} onClick={() => pick(t.key)}>
          {inner}
        </button>
      )}
    />
  );
}

export default CampaignPlatformTabs;
