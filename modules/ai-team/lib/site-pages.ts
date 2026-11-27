/**
 * LIRE LES PAGES DU SITE VITRINE AVANT D'EN PARLER (25/11/2026 : « elles concluent avant d'avoir vérifié » — trois tâches
 * de Sergey affirmaient un manque qu'une lecture de la page aurait démenti).
 *
 * Le code lit le HTML servi (jamais un résumé) : code de réponse, titre, robots, canonique, titres, liens et boutons
 * avec leur destination. Et, pour chaque page visée, lesquelles des pages lues y mènent. Limites demandées par la
 * direction : une requête par seconde au plus, en série, arrêt au premier 503. Une lecture échouée est dite « non lue » :
 * elle ne prouve rien.
 */
export type PageFacts = { url: string; status: number | null; title: string; robots: string; canonical: string; headings: string[]; links: { texte: string; vers: string }[]; buttons: string[]; video: boolean; utmInternes: string[] };
type Fetcher = (url: string) => Promise<{ status: number; html: string }>;

const ORIGIN = "https://tim-management.co";
const ALWAYS = [`${ORIGIN}/`, `${ORIGIN}/contact`, `${ORIGIN}/offres`];
const MAX_PAGES = 9;

const textOf = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;|&rsquo;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const attr = (tag: string, name: string) => new RegExp(`\\b${name}=["']([^"']*)["']`, "i").exec(tag)?.[1] ?? "";

/** Ce que dit le HTML servi d'une page. Pure (testée). */
export function factsOf(url: string, status: number, html: string): PageFacts {
  const body = html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ");
  const meta = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const links = [...body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].flatMap((m) => {
    const href = attr(m[1], "href");
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) return [];
    return [{ texte: (textOf(m[2]) || attr(m[1], "aria-label")).slice(0, 80), vers: href.replace(ORIGIN, "") || "/" }];
  });
  const seen = new Set<string>();
  return {
    url,
    status,
    title: textOf(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ""),
    robots: meta.filter((m) => attr(m, "name").toLowerCase() === "robots").map((m) => attr(m, "content"))[0] ?? "",
    canonical: [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((l) => attr(l, "rel") === "canonical").map((l) => attr(l, "href"))[0] ?? "",
    headings: [...body.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => `h${m[1]} ${textOf(m[2])}`.slice(0, 140)).slice(0, 40),
    links: links.filter((l) => (seen.has(`${l.texte}|${l.vers}`) ? false : (seen.add(`${l.texte}|${l.vers}`), true))).slice(0, 140),
    buttons: [...new Set([...body.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)].map((m) => textOf(m[1]).slice(0, 80)).filter(Boolean))].slice(0, 30),
    video: /<video\b|<iframe\b[^>]*(youtube|vimeo)/i.test(body),
    utmInternes: links.filter((l) => /^\//.test(l.vers) && /[?&]utm_/.test(l.vers)).map((l) => l.vers),
  };
}

const defaultFetch: Fetcher = async (url) => {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TIM-Support)" }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  return { status: res.status, html: await res.text() };
};

export type SiteReading = { luLe: string; pages: PageFacts[]; nonLues: string[]; liensVersLesPagesVisees: Record<string, string[]>; limite: string };

/** Lit les pages visées (et l'accueil, /contact, /offres), et dit lesquelles mènent à chaque page visée. */
export async function readSitePages(urls: string[], o: { fetcher?: Fetcher; waitMs?: number; now?: Date } = {}): Promise<SiteReading> {
  const targets = urls.filter((u) => u.startsWith(`${ORIGIN}/`) || u === ORIGIN).map((u) => u.replace(/\/$/, "") || ORIGIN);
  const queue = [...new Set([...targets, ...ALWAYS].map((u) => (u === ORIGIN ? `${ORIGIN}/` : u)))].slice(0, MAX_PAGES);
  const pages: PageFacts[] = [];
  const nonLues: string[] = [];
  let stop = false;
  for (const [i, url] of queue.entries()) {
    if (stop) {
      nonLues.push(url);
      continue;
    }
    if (i) await new Promise((r) => setTimeout(r, o.waitMs ?? 1_000));
    try {
      const r = await (o.fetcher ?? defaultFetch)(url);
      if (r.status === 503) stop = true;
      if (r.status === 200) pages.push(factsOf(url, r.status, r.html));
      else if (r.status === 404 || r.status === 410) pages.push({ url, status: r.status, title: "", robots: "", canonical: "", headings: [], links: [], buttons: [], video: false, utmInternes: [] });
      else nonLues.push(url);
    } catch {
      nonLues.push(url);
    }
  }
  const path = (u: string) => u.replace(ORIGIN, "").replace(/\/$/, "") || "/";
  const liensVersLesPagesVisees = Object.fromEntries(
    [...new Set(targets)].map((t) => [path(t), pages.filter((p) => path(p.url) !== path(t) && p.links.some((l) => path(l.vers.replace(/[?#].*$/, "")) === path(t))).map((p) => path(p.url))]),
  );
  return { luLe: (o.now ?? new Date()).toISOString(), pages, nonLues, liensVersLesPagesVisees, limite: "Seules ces pages ont été lues : l'absence d'un lien ici ne prouve pas qu'il n'existe nulle part sur le site. Une page non lue ne prouve rien." };
}
