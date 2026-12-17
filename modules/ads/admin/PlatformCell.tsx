"use client";

import { platformLabel } from "@/modules/ads/lib/platforms";

/** La régie d'une campagne dans la liste : « Google Ads », pas « google ». */
export function PlatformCell({ cellData }: { cellData?: unknown }) {
  const key = typeof cellData === "string" ? cellData : "meta";
  return (
    <span className="ads-regie-cell">
      <span className={`ads-regies__dot ads-regies__dot--${key}`} aria-hidden />
      {platformLabel(key).replace(/^Meta$/, "Meta Ads")}
    </span>
  );
}

export default PlatformCell;
