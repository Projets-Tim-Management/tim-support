"use client";

import { useEffect, useState, type ReactNode } from "react";

import { uploadFile } from "@/core/lib/media-upload";
import { Dialog, Field, Seg } from "@/modules/marketing/admin/email-design-ui";
import { COLORS, MAX_TEXT, RADIUS_ELEMENTS, RADIUS_LABELS, TINTS, type Align, type RadiusLevel, type Block, type Card, type ChatMessage, type ListItem, type Theme, type Tile } from "@/modules/marketing/lib/email-design/types";

/**
 * Les réglages du bloc sélectionné (colonne de droite de l'éditeur), et ceux du
 * style général. Chaque réglage modifie le bloc aussitôt : le canevas suit.
 */

const Text = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) => (
  <input className="ed-input" value={value} placeholder={placeholder} maxLength={MAX_TEXT} onChange={(e) => onChange(e.target.value)} />
);
const Area = ({ value, onChange, rows = 4 }: { value: string; onChange: (v: string) => void; rows?: number }) => (
  <textarea className="ed-input ed-input--area" rows={rows} value={value} maxLength={MAX_TEXT} onChange={(e) => onChange(e.target.value)} />
);

const AlignPick = ({ value, onChange }: { value: Align; onChange: (v: Align) => void }) => (
  <Seg value={value} onChange={onChange} options={[{ value: "left", label: "⇤ Gauche" }, { value: "center", label: "↔ Centré" }]} />
);

/** Des pastilles de couleur, et une couleur libre. */
function Swatches({ value, palette, onChange }: { value: string; palette: { label: string; value: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="ed-swatches">
      {palette.map((c) => (
        <button
          key={c.value}
          type="button"
          title={c.label}
          aria-label={c.label}
          className={`ed-swatch${c.value.toLowerCase() === value.toLowerCase() ? " is-on" : ""}`}
          style={{ background: c.value }}
          onClick={() => onChange(c.value)}
        />
      ))}
      <input type="color" className="ed-swatch ed-swatch--free" value={value} title="Couleur libre" onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

type Usage = "email" | "style";
type MediaItem = { id: number | string; url?: string | null; filename?: string | null; mimeType?: string | null; emailUsage?: string | null };

/** Pose l'étiquette « E-mail » (ou « E-mail · Style ») sur une image de la médiathèque, sans en retirer une déjà posée. */
async function tagMedia(id: number | string, usage: Usage, current?: string | null) {
  if (current === "style" || current === usage) return;
  await fetch(`/payload-api/media/${id}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailUsage: usage }),
  }).catch(() => undefined);
}

/** Combien d'images par page de la médiathèque. */
const PAGE = 48;

/**
 * La médiathèque, en fenêtre : les images des e-mails, les logos du style, ou
 * toutes. Recherche par nom de fichier, et « Voir plus » : aucune image n'est
 * hors d'atteinte, aussi ancienne soit-elle.
 */
function MediaPicker({ usage, onPick, onClose }: { usage: Usage; onPick: (m: MediaItem) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"email" | "style" | "all">(usage === "style" ? "style" : "email");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ "where[and][0][mimeType][like]": "image", sort: "-createdAt", limit: String(PAGE), page: String(page), depth: "0" });
    if (tab !== "all") params.set("where[and][1][emailUsage][equals]", tab);
    if (query.trim()) params.set("where[and][2][filename][like]", query.trim());
    const timer = setTimeout(() => {
      fetch(`/payload-api/media?${params}`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : { docs: [] }))
        .then((j: { docs?: MediaItem[]; hasNextPage?: boolean }) => {
          if (cancelled) return;
          const found = (j.docs ?? []).filter((m) => m.url);
          setItems((cur) => (page === 1 ? found : [...(cur ?? []), ...found]));
          setMore(Boolean(j.hasNextPage));
        })
        .catch(() => !cancelled && setItems((cur) => cur ?? []));
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, query, page]);
  return (
    <Dialog label="Médiathèque" panelClassName="ed-picker__panel" onClose={onClose}>
        <header className="ed-picker__head">
          <strong>Médiathèque</strong>
          {/* Un nouvel onglet ou une nouvelle recherche repart de la première page. */}
          <Seg value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={[{ value: "email", label: "E-mail" }, { value: "style", label: "Style" }, { value: "all", label: "Tout" }]} />
          <input className="ed-input ed-picker__search" value={query} placeholder="Rechercher un fichier…" onChange={(e) => { setQuery(e.target.value); setPage(1); }} aria-label="Rechercher une image" />
          <button type="button" className="ed-link" onClick={onClose}>Fermer ✕</button>
        </header>
        <div className="ed-picker__grid">
          {items === null && <p className="ed-field__hint">Chargement…</p>}
          {items?.length === 0 && <p className="ed-field__hint">{query.trim() ? "Aucune image ne correspond." : "Aucune image ici pour l'instant."}</p>}
          {items?.map((m) => (
            <button key={m.id} type="button" className="ed-picker__item" title={m.filename ?? ""} onClick={() => onPick(m)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- vignette d'un fichier de la médiathèque */}
              <img src={m.url!} alt="" loading="lazy" />
              {m.emailUsage && <span className="ed-picker__tag">{m.emailUsage === "style" ? "Style" : "E-mail"}</span>}
            </button>
          ))}
        </div>
        {more && (
          <button type="button" className="ed-btn ed-btn--small ed-picker__more" onClick={() => setPage((n) => n + 1)}>
            Voir plus
          </button>
        )}
    </Dialog>
  );
}

/**
 * Une image : téléversée (elle entre dans la médiathèque avec l'étiquette
 * « E-mail », ou « E-mail · Style » pour un logo de marque), choisie dans la
 * médiathèque (elle reçoit l'étiquette), ou donnée par son adresse.
 */
function ImageInput({ value, onChange, usage = "email" }: { value: string; onChange: (v: string) => void; usage?: Usage }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  return (
    <div className="ed-image">
      {/* eslint-disable-next-line @next/next/no-img-element -- vignette d'une image d'e-mail, servie telle quelle par son adresse publique */}
      {value && <img src={value} alt="" className="ed-image__thumb" />}
      <div className="ed-image__row">
        <label className="ed-btn ed-btn--small">
          {busy ? "Envoi…" : "Téléverser"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            hidden
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setBusy(true);
              setError(null);
              const r = await uploadFile(file);
              if (r.ok && r.doc.url) {
                await tagMedia(r.doc.id, usage);
                onChange(r.doc.url);
              } else setError(r.ok ? "Le fichier est enregistré mais sans adresse." : r.message);
              setBusy(false);
            }}
          />
        </label>
        <button type="button" className="ed-btn ed-btn--small" onClick={() => setPicking(true)}>
          Médiathèque
        </button>
        {value && (
          <button type="button" className="ed-link" onClick={() => onChange("")}>
            Retirer
          </button>
        )}
      </div>
      <input className="ed-input" value={value} placeholder="ou collez l'adresse d'une image (https://…)" onChange={(e) => onChange(e.target.value.trim())} />
      {error && <span className="ed-field__error">{error}</span>}
      {picking && (
        <MediaPicker
          usage={usage}
          onClose={() => setPicking(false)}
          onPick={(m) => {
            setPicking(false);
            if (!m.url) return;
            void tagMedia(m.id, usage, m.emailUsage);
            onChange(m.url);
          }}
        />
      )}
    </div>
  );
}

/** Une liste modifiable : ajouter, retirer, monter, descendre. */
function List<T>({ items, max, make, onChange, render, addLabel }: { items: T[]; max: number; make: () => T; onChange: (v: T[]) => void; render: (item: T, set: (v: T) => void) => ReactNode; addLabel: string }) {
  const set = (i: number, v: T) => onChange(items.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: number) => {
    const next = [...items];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    onChange(next);
  };
  return (
    <div className="ed-list">
      {items.map((item, i) => (
        <div key={i} className="ed-list__item">
          <div className="ed-list__bar">
            <span className="ed-list__num">{i + 1}</span>
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">↑</button>
            <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">↓</button>
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Retirer">✕</button>
          </div>
          {render(item, (v) => set(i, v))}
        </div>
      ))}
      {items.length < max && (
        <button type="button" className="ed-btn ed-btn--small" onClick={() => onChange([...items, make()])}>
          ＋ {addLabel}
        </button>
      )}
    </div>
  );
}

const TEXT_HINT = "**gras**, [texte du lien](https://…) et {{prenom}} sont acceptés.";

/** Les réglages d'un bloc. `update` reçoit le bloc entier, modifié. */
export function BlockSettings({ block, update }: { block: Block; update: (b: Block) => void }) {
  const set = <K extends string>(key: K, value: unknown) => update({ ...block, [key]: value } as Block);

  switch (block.type) {
    case "header":
      return (
        <>
          <Field label="Logo">
            <Seg value={block.logo} onChange={(v) => set("logo", v)} options={[{ value: "tim", label: "TIM" }, { value: "custom", label: "De marque" }, { value: "none", label: "Aucun" }]} />
          </Field>
          {block.logo === "custom" && (
            <Field label="Logo de cet en-tête" hint="Vide : le logo de marque, réglé une fois dans l'onglet Style. Un logo ajouté ici reste propre à cet en-tête.">
              <ImageInput value={block.logoUrl} usage="style" onChange={(v) => set("logoUrl", v)} />
            </Field>
          )}
          {block.logo !== "none" && (
            <Field label="Taille du logo">
              <Seg value={block.logoSize} onChange={(v) => set("logoSize", v)} options={[{ value: "small", label: "Petit" }, { value: "medium", label: "Moyen" }, { value: "large", label: "Grand" }]} />
            </Field>
          )}
          <Field label="Disposition">
            <Seg value={block.layout} onChange={(v) => set("layout", v)} options={[{ value: "split", label: "Logo à gauche" }, { value: "center", label: "Tout centré" }]} />
          </Field>
          <Field label={block.layout === "center" ? "Sous le logo" : "À droite"}>
            <Seg value={block.right} onChange={(v) => set("right", v)} options={[{ value: "text", label: "Mention" }, { value: "photo", label: "Photo" }, { value: "button", label: "Bouton" }, { value: "none", label: "Rien" }]} />
          </Field>
          {block.right === "text" && (
            <Field label="Mention" hint="Par exemple « Nouveauté · Décembre ».">
              <Text value={block.note} onChange={(v) => set("note", v)} />
            </Field>
          )}
          {block.right === "photo" && (
            <>
              <Field label="Photo" hint="Un portrait (la personne qui écrit) ou une petite image.">
                <ImageInput value={block.photoUrl} onChange={(v) => set("photoUrl", v)} />
              </Field>
              <Field label="Forme">
                <Seg value={block.photoShape} onChange={(v) => set("photoShape", v)} options={[{ value: "round", label: "Ronde" }, { value: "rounded", label: "Rectangle arrondi" }]} />
              </Field>
              <Field label="Taille">
                <Seg value={block.photoSize} onChange={(v) => set("photoSize", v)} options={[{ value: "small", label: "Petite" }, { value: "medium", label: "Moyenne" }, { value: "large", label: "Grande" }]} />
              </Field>
            </>
          )}
          {block.right === "button" && (
            <Field label="Bouton">
              <Text value={block.buttonLabel} placeholder="Texte du bouton" onChange={(v) => set("buttonLabel", v)} />
              <Text value={block.buttonUrl} placeholder="https://…" onChange={(v) => set("buttonUrl", v)} />
            </Field>
          )}
          <Field label="Fond" hint="Blanc : l'en-tête se fond dans l'e-mail ; une teinte : il devient un bandeau arrondi.">
            <Swatches value={block.tint} palette={TINTS} onChange={(v) => set("tint", v)} />
          </Field>
        </>
      );
    case "hero":
      return (
        <>
          <Field label="Fond du panneau">
            <Swatches value={block.tint} palette={TINTS} onChange={(v) => set("tint", v)} />
          </Field>
          <Field label="Pastille" hint="Vide : pas de pastille.">
            <Text value={block.pill} onChange={(v) => set("pill", v)} />
          </Field>
          <Field label="Grand titre" hint="Un retour à la ligne coupe le titre.">
            <Area value={block.title} rows={2} onChange={(v) => set("title", v)} />
          </Field>
          <Field label="Phrase" hint={TEXT_HINT}>
            <Area value={block.text} rows={3} onChange={(v) => set("text", v)} />
          </Field>
          <Field label="Bouton" hint="Vide : pas de bouton.">
            <Text value={block.buttonLabel} placeholder="Texte du bouton" onChange={(v) => set("buttonLabel", v)} />
            <Text value={block.buttonUrl} placeholder="https://…" onChange={(v) => set("buttonUrl", v)} />
          </Field>
          <Field label="Image (facultative)">
            <ImageInput value={block.imageUrl} onChange={(v) => set("imageUrl", v)} />
          </Field>
          {block.imageUrl && (
            <Field label="Place de l'image">
              <Seg value={block.imagePosition} onChange={(v) => set("imagePosition", v)} options={[{ value: "below", label: "Sous le bouton" }, { value: "right", label: "À droite du titre" }]} />
            </Field>
          )}
          <Field label="Alignement">
            <AlignPick value={block.align} onChange={(v) => set("align", v)} />
          </Field>
        </>
      );
    case "heading":
      return (
        <>
          <Field label="Sur-titre" hint="En petites capitales, couleur d'accent. Vide : pas de sur-titre.">
            <Text value={block.eyebrow} onChange={(v) => set("eyebrow", v)} />
          </Field>
          <Field label="Titre">
            <Area value={block.title} rows={2} onChange={(v) => set("title", v)} />
          </Field>
          <Field label="Alignement">
            <AlignPick value={block.align} onChange={(v) => set("align", v)} />
          </Field>
        </>
      );
    case "text":
      return (
        <>
          <Field label="Texte" hint={TEXT_HINT}>
            <Area value={block.text} rows={8} onChange={(v) => set("text", v)} />
          </Field>
          <Field label="Taille">
            <Seg value={block.size} onChange={(v) => set("size", v)} options={[{ value: "small", label: "Petit" }, { value: "normal", label: "Normal" }, { value: "large", label: "Grand" }]} />
          </Field>
          <Field label="Alignement">
            <AlignPick value={block.align} onChange={(v) => set("align", v)} />
          </Field>
        </>
      );
    case "image":
      return (
        <>
          <Field label="Image" hint="PNG, JPG ou GIF. Les vidéos ne s'affichent pas dans un e-mail.">
            <ImageInput value={block.url} onChange={(v) => set("url", v)} />
          </Field>
          <Field label="Largeur">
            <Seg value={block.width} onChange={(v) => set("width", v)} options={[{ value: 100, label: "Pleine" }, { value: 75, label: "3/4" }, { value: 50, label: "1/2" }]} />
          </Field>
          <Field label="Alignement">
            <AlignPick value={block.align} onChange={(v) => set("align", v)} />
          </Field>
          <Field label="Coins arrondis">
            <Seg value={block.rounded ? "oui" : "non"} onChange={(v) => set("rounded", v === "oui")} options={[{ value: "oui", label: "Oui" }, { value: "non", label: "Non" }]} />
          </Field>
          <Field label="Lien au clic (facultatif)">
            <Text value={block.link} placeholder="https://…" onChange={(v) => set("link", v)} />
          </Field>
          <Field label="Description de l'image" hint="Lue quand les images sont bloquées.">
            <Text value={block.alt} onChange={(v) => set("alt", v)} />
          </Field>
        </>
      );
    case "button":
      return (
        <>
          <Field label="Texte du bouton">
            <Text value={block.label} onChange={(v) => set("label", v)} />
          </Field>
          <Field label="Lien">
            <Text value={block.url} placeholder="https://…" onChange={(v) => set("url", v)} />
          </Field>
          <Field label="Style">
            <Seg value={block.style} onChange={(v) => set("style", v)} options={[{ value: "dark", label: "Sombre" }, { value: "accent", label: "Accent" }, { value: "outline", label: "Contour" }]} />
          </Field>
          <Field label="Alignement">
            <AlignPick value={block.align} onChange={(v) => set("align", v)} />
          </Field>
        </>
      );
    case "tiles":
      return (
        <Field label="Tuiles (3 au plus)">
          <List<Tile>
            items={block.tiles}
            max={3}
            addLabel="Ajouter une tuile"
            make={() => ({ icon: "⭐", title: "Atout", text: "Une ligne courte.", color: "#f6f7f9" })}
            onChange={(v) => set("tiles", v)}
            render={(x, s) => (
              <>
                <div className="ed-row">
                  <input className="ed-input ed-input--icon" value={x.icon} onChange={(e) => s({ ...x, icon: e.target.value })} aria-label="Icône" />
                  <Text value={x.title} onChange={(v) => s({ ...x, title: v })} />
                </div>
                <Text value={x.text} onChange={(v) => s({ ...x, text: v })} />
                <Swatches value={x.color} palette={TINTS} onChange={(v) => s({ ...x, color: v })} />
              </>
            )}
          />
        </Field>
      );
    case "cards":
      return (
        <Field label="Cartes (2 au plus)">
          <List<Card>
            items={block.cards}
            max={2}
            addLabel="Ajouter une carte"
            make={() => ({ tag: "Étiquette", color: "#4b57d6", tint: "#eef1ff", items: [{ text: "Premier point" }], linkLabel: "", linkUrl: "" })}
            onChange={(v) => set("cards", v)}
            render={(c, s) => (
              <>
                <Text value={c.tag} placeholder="Étiquette" onChange={(v) => s({ ...c, tag: v })} />
                <span className="ed-field__label">Couleur</span>
                <Swatches value={c.color} palette={COLORS} onChange={(v) => s({ ...c, color: v })} />
                <span className="ed-field__label">Fond de l&apos;étiquette</span>
                <Swatches value={c.tint} palette={TINTS} onChange={(v) => s({ ...c, tint: v })} />
                <span className="ed-field__label">Points</span>
                <List<ListItem>
                  items={c.items}
                  max={6}
                  addLabel="Ajouter un point"
                  make={() => ({ text: "Nouveau point" })}
                  onChange={(v) => s({ ...c, items: v })}
                  render={(i, si) => (
                    <>
                      <Text value={i.text} onChange={(v) => si({ ...i, text: v })} />
                      <Text value={i.url ?? ""} placeholder="Lien (facultatif)" onChange={(v) => si({ ...i, url: v })} />
                    </>
                  )}
                />
                <Text value={c.linkLabel} placeholder="Lien en bas de carte (texte)" onChange={(v) => s({ ...c, linkLabel: v })} />
                <Text value={c.linkUrl} placeholder="https://…" onChange={(v) => s({ ...c, linkUrl: v })} />
              </>
            )}
          />
        </Field>
      );
    case "steps":
      return (
        <>
          <Field label="Étapes (4 au plus)">
            <List<string> items={block.steps} max={4} addLabel="Ajouter une étape" make={() => "Nouvelle étape"} onChange={(v) => set("steps", v)} render={(x, s) => <Text value={x} onChange={s} />} />
          </Field>
          <Field label="Style des numéros" hint="Pastille et cercle suivent l'arrondi des pastilles (onglet Style).">
            <Seg value={block.numberStyle} onChange={(v) => set("numberStyle", v)} options={[{ value: "text", label: "Texte" }, { value: "filled", label: "Pastille" }, { value: "ring", label: "Cercle" }]} />
          </Field>
          <Field label="Format">
            <Seg value={block.numberFormat} onChange={(v) => set("numberFormat", v)} options={[{ value: "padded", label: "01, 02, 03" }, { value: "plain", label: "1, 2, 3" }]} />
          </Field>
          <Field label="Couleur des numéros" hint="Pour le texte, la pastille ou le cercle.">
            <Swatches value={block.numberColor || "#000000"} palette={COLORS} onChange={(v) => set("numberColor", v)} />
            {block.numberColor ? (
              <button type="button" className="ed-link" onClick={() => set("numberColor", "")}>
                Revenir à la couleur d&apos;accent du style
              </button>
            ) : (
              <span className="ed-field__hint">Actuellement : la couleur d&apos;accent du style.</span>
            )}
          </Field>
          <Field label="Taille des numéros">
            <Seg value={block.numberSize} onChange={(v) => set("numberSize", v)} options={[{ value: "small", label: "Petite" }, { value: "medium", label: "Moyenne" }, { value: "large", label: "Grande" }]} />
          </Field>
          <Field label="Fond">
            <Swatches value={block.tint} palette={[{ label: "Gris", value: "#f6f7f9" }, ...TINTS.filter((x) => x.value !== "#f6f7f9")]} onChange={(v) => set("tint", v)} />
          </Field>
          <Field label="Séparateurs entre les étapes">
            <Seg value={block.dividers ? "oui" : "non"} onChange={(v) => set("dividers", v === "oui")} options={[{ value: "oui", label: "Avec" }, { value: "non", label: "Sans" }]} />
          </Field>
        </>
      );
    case "chat":
      return (
        <>
          <Field label="En-tête de la conversation">
            <div className="ed-row">
              <input className="ed-input ed-input--icon" value={block.icon} onChange={(e) => set("icon", e.target.value)} aria-label="Icône" />
              <Text value={block.title} onChange={(v) => set("title", v)} />
            </div>
            <Text value={block.subtitle} onChange={(v) => set("subtitle", v)} />
          </Field>
          <Field label="Pastille d'état">
            <Seg value={block.status.trim() ? "oui" : "non"} onChange={(v) => set("status", v === "oui" ? block.status.trim() || "● En ligne" : "")} options={[{ value: "oui", label: "Affichée" }, { value: "non", label: "Masquée" }]} />
          </Field>
          {block.status.trim() && (
            <>
              <Field label="Texte de la pastille" hint="Par exemple « ● En ligne », « 3 nouveaux », « Chantier actif ».">
                <Text value={block.status} onChange={(v) => set("status", v)} />
              </Field>
              <Field label="Couleur du texte">
                <Swatches value={block.statusColor} palette={[{ label: "Vert", value: "#1a8a52" }, ...COLORS.filter((c) => c.value !== "#1a8a52")]} onChange={(v) => set("statusColor", v)} />
              </Field>
              <Field label="Fond de la pastille">
                <Swatches value={block.statusTint} palette={TINTS} onChange={(v) => set("statusTint", v)} />
              </Field>
            </>
          )}
          <Field label="« En train d'écrire » (•••)">
            <Seg value={block.typing ? "oui" : "non"} onChange={(v) => set("typing", v === "oui")} options={[{ value: "non", label: "Non" }, { value: "oui", label: "Oui, en bas" }]} />
          </Field>
          {block.typing && (
            <Field label="Qui écrit (facultatif)" hint="Par exemple « Sophie · Conductrice de travaux ». Vide : seulement les trois points.">
              <Text value={block.typingWho} onChange={(v) => set("typingWho", v)} />
            </Field>
          )}
          <Field label="Messages">
            <List<ChatMessage>
              items={block.messages}
              max={6}
              addLabel="Ajouter un message"
              make={() => ({ who: "Prénom · Métier", text: "Nouveau message", mine: false })}
              onChange={(v) => set("messages", v)}
              render={(m, s) => (
                <>
                  <Seg value={m.mine ? "moi" : "eux"} onChange={(v) => s({ ...m, mine: v === "moi" })} options={[{ value: "eux", label: "Reçu (gris)" }, { value: "moi", label: "Envoyé (couleur)" }]} />
                  {!m.mine && <Text value={m.who} placeholder="Qui écrit" onChange={(v) => s({ ...m, who: v })} />}
                  <Text value={m.text} onChange={(v) => s({ ...m, text: v })} />
                  <Text value={m.file ?? ""} placeholder="Pièce jointe (facultative), ex. plan.pdf" onChange={(v) => s({ ...m, file: v })} />
                </>
              )}
            />
          </Field>
        </>
      );
    case "cta":
      return (
        <>
          <Field label="Titre">
            <Text value={block.title} onChange={(v) => set("title", v)} />
          </Field>
          <Field label="Phrase">
            <Text value={block.text} onChange={(v) => set("text", v)} />
          </Field>
          <Field label="Bouton" hint="Vide : pas de bouton.">
            <Text value={block.buttonLabel} placeholder="Texte du bouton" onChange={(v) => set("buttonLabel", v)} />
            <Text value={block.buttonUrl} placeholder="https://…" onChange={(v) => set("buttonUrl", v)} />
          </Field>
          <p className="ed-field__hint">Le fond prend la couleur sombre du style, le bouton la couleur d&apos;accent.</p>
        </>
      );
    case "divider":
      return (
        <>
          <Field label="Hauteur">
            <Seg value={block.space} onChange={(v) => set("space", v)} options={[{ value: "small", label: "Petite" }, { value: "large", label: "Grande" }]} />
          </Field>
          <Field label="Ligne">
            <Seg value={block.line ? "oui" : "non"} onChange={(v) => set("line", v === "oui")} options={[{ value: "non", label: "Sans" }, { value: "oui", label: "Avec" }]} />
          </Field>
        </>
      );
    case "signature":
      return (
        <Field label="Texte" hint={TEXT_HINT}>
          <Area value={block.text} rows={4} onChange={(v) => set("text", v)} />
        </Field>
      );
  }
}

/**
 * Les arrondis, par type d'élément : on les définit une fois, tout l'e-mail les
 * suit (03/12/2026). Chaque ligne montre un petit carré à l'arrondi choisi.
 */
function RadiusTable({ theme, update }: { theme: Theme; update: (t: Theme) => void }) {
  return (
    <div className="ed-radii">
      {RADIUS_ELEMENTS.map((el) => {
        const levels = Object.keys(el.px) as RadiusLevel[];
        const current = theme.radii[el.key];
        const px = Math.min(el.px[current] ?? 0, 14);
        return (
          <div key={el.key} className="ed-radii__row">
            <div className="ed-radii__head">
              <span className="ed-radii__sample" style={{ borderRadius: current === "full" ? 999 : px }} aria-hidden />
              <span>
                <span className="ed-field__label">{el.label}</span>
                <span className="ed-field__hint"> — {el.hint}</span>
              </span>
            </div>
            <Seg<RadiusLevel>
              value={current}
              onChange={(v) => update({ ...theme, radii: { ...theme.radii, [el.key]: v } })}
              options={levels.map((l) => ({ value: l, label: RADIUS_LABELS[l] }))}
            />
          </div>
        );
      })}
    </div>
  );
}

/** Le style général : trois couleurs pour tout l'e-mail. */
export function ThemeSettings({ theme, update }: { theme: Theme; update: (t: Theme) => void }) {
  return (
    <>
      <Field label="Logo de marque" hint="Rangé dans la médiathèque, dossier « Style ». Les en-têtes « De marque » l'utilisent.">
        <ImageInput value={theme.logoUrl} usage="style" onChange={(v) => update({ ...theme, logoUrl: v })} />
      </Field>
      <Field label="Arrondis" hint="Définis une fois par type d'élément : tout l'e-mail les suit.">
        <RadiusTable theme={theme} update={update} />
      </Field>
      <Field label="Couleur d'accent" hint="Sur-titres, coches, bouton du bandeau final.">
        <Swatches value={theme.accent} palette={COLORS} onChange={(v) => update({ ...theme, accent: v })} />
      </Field>
      <Field label="Couleur sombre" hint="Titres, bouton principal, bandeau final.">
        <Swatches value={theme.dark} palette={[{ label: "Anthracite", value: "#22242c" }, { label: "Marine", value: "#1f2a44" }, { label: "Noir", value: "#111111" }, { label: "Indigo foncé", value: "#2d2a6e" }]} onChange={(v) => update({ ...theme, dark: v })} />
      </Field>
      <Field label="Fond autour de l'e-mail">
        <Swatches value={theme.background} palette={[{ label: "Gris clair", value: "#f4f5f7" }, ...TINTS]} onChange={(v) => update({ ...theme, background: v })} />
      </Field>
    </>
  );
}
