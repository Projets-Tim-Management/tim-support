import Link from "next/link";

import { dayKey, PARIS_TZ as TZ } from "@/core/lib/dates";

import { FEED_DAYS, FEED_MAX, type FeedItem } from "./data-feed";

/**
 * « Activité commerciale » : le fil des opportunités sur 15 jours, le plus
 * récent en haut, dans un tiers de la largeur. Une ligne par fait : l'heure
 * (ou le jour), l'entreprise, la nature, et une phrase coupée par trois petits
 * points. Toute la ligne ouvre la fiche. Voir data-feed.ts.
 */

/** La veille d'un jour « AAAA-MM-JJ », par le calendrier : juste aussi le lendemain d'un changement d'heure. */
const dayBefore = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
};

/** « 14:05 » aujourd'hui, « hier », sinon « 28 nov. ». */
export function when(iso: string, now: number): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const day = dayKey(new Date(ms));
  const today = dayKey(new Date(now));
  if (day === today) return new Date(ms).toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  if (day === dayBefore(today)) return "hier";
  return new Date(ms).toLocaleDateString("fr-FR", { timeZone: TZ, day: "numeric", month: "short" });
}

export default function OpportunityFeed({ items, now }: { items: FeedItem[]; now: number }) {
  return (
    <section className="home-section home-feed" aria-label="Activité commerciale">
      <header className="home-section__head">
        <h2 className="home-section__title">Activité commerciale</h2>
        <span className="home-section__count">{items.length >= FEED_MAX ? `${FEED_MAX}+` : items.length}</span>
        <span className="home-feed__span">{FEED_DAYS} jours</span>
      </header>

      {items.length === 0 ? (
        <div className="home-empty">
          <p className="home-empty__text">Rien sur les opportunités ces {FEED_DAYS} derniers jours.</p>
        </div>
      ) : (
        <ol className="home-feed__list">
          {items.map((it) => (
            <li key={it.id}>
              <Link className="home-feed__item" href={it.href} title={`${it.company} — ${it.text}`}>
                <span className="home-feed__top">
                  <span className={`home-feed__kind home-feed__kind--${it.kind}`}>{it.label}</span>
                  <span className="home-feed__company">{it.company}</span>
                  <time className="home-feed__when" dateTime={it.at}>
                    {when(it.at, now)}
                  </time>
                </span>
                <span className="home-feed__text">{it.text}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
