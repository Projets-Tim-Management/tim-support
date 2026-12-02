"use client";

import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { ClaudeDialog, PreviewDialog, type Generated } from "@/modules/marketing/admin/EmailDesignDialogs";
import { BlockSettings, ThemeSettings } from "@/modules/marketing/admin/EmailDesignSettings";
import { Field, Seg } from "@/modules/marketing/admin/email-design-ui";
import { FOOTER_ADDRESS, mobileRules, renderBlock } from "@/modules/marketing/lib/email-design/render";
import { BLOCK_CATALOG, blockId, newBlock, radiusPx, type Block, type BlockType, type Design, type Theme } from "@/modules/marketing/lib/email-design/types";

import "./email-designer.scss";

/**
 * L'éditeur de designs d'e-mail, dans l'esprit de Brevo (03/12/2026) :
 *  - à gauche, les blocs (à glisser dans l'e-mail, ou à cliquer pour les ajouter)
 *    et le style (couleurs, logo de marque, arrondis) ;
 *  - au centre, l'e-mail tel qu'il partira, sur ordinateur ou sur téléphone —
 *    chaque bloc est rendu par le moteur de l'envoi (render.ts) : un clic le
 *    sélectionne, on le glisse pour le déplacer, sa barre le monte, le descend,
 *    le duplique ou le supprime ;
 *  - à droite, les réglages du bloc sélectionné, sinon ceux de l'e-mail.
 * Rien ne part d'ici (sauf un test) : on enregistre, puis on choisit le design
 * dans l'écran E-mail de masse.
 */

type Preset = { key: string; label: string; subject: string; preheader: string; design: Design };
type Initial = { id: string | null; name: string; subject: string; preheader: string; design: Design };

const API = "/payload-api/email-designs";
const BACK = "/admin/emails-de-masse";
const CATALOG = new Map(BLOCK_CATALOG.map((c) => [c.type, c]));

/**
 * Le HTML d'un bloc dans le canevas, mémorisé : une frappe ne redessine que le
 * bloc modifié (les autres gardent le même objet), pas tout l'e-mail. Le style
 * change-t-il ? Tous les blocs sont redessinés, puisque tous en dépendent.
 * Le HTML vient du moteur de rendu, où tout texte saisi est échappé ; ses liens
 * ne reçoivent pas les clics (CSS `pointer-events`).
 */
const BlockHtml = memo(function BlockHtml({ block, theme }: { block: Block; theme: Theme }) {
  const html = useMemo(() => renderBlock(block, { theme, firstName: "Prénom", editor: true }), [block, theme]);
  return <div className="ed-block__html" dangerouslySetInnerHTML={{ __html: html }} />;
});

export default function EmailDesigner({ initial, presets }: { initial: Initial; presets: Preset[] }) {
  const router = useRouter();
  const [id, setId] = useState(initial.id);
  const [name, setName] = useState(initial.name);
  const [subject, setSubject] = useState(initial.subject);
  const [preheader, setPreheader] = useState(initial.preheader);
  const [design, setDesign] = useState<Design>(initial.design);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"blocs" | "style">("blocs");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [dialog, setDialog] = useState<"preview" | "claude" | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const drag = useRef<{ kind: "new"; type: BlockType } | { kind: "move"; id: string } | null>(null);

  // Quitter avec des changements non enregistrés : le navigateur prévient.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => {
    setDirty(true);
    setNotice(null);
  };
  const change = (next: Design) => {
    setDesign(next);
    touch();
  };
  const blocks = design.blocks;
  const current = blocks.find((b) => b.id === selected) ?? null;

  const insert = (block: Block, at: number) => {
    const next = [...blocks];
    next.splice(Math.max(0, Math.min(at, next.length)), 0, block);
    change({ ...design, blocks: next });
    setSelected(block.id);
  };
  const add = (type: BlockType) => insert(newBlock(type), selected ? blocks.findIndex((b) => b.id === selected) + 1 : blocks.length);
  /** Déplace un bloc à la position `to`, comptée dans la liste AVANT son retrait. */
  const move = (bid: string, to: number) => {
    const from = blocks.findIndex((b) => b.id === bid);
    if (from < 0) return;
    const next = [...blocks];
    const [b] = next.splice(from, 1);
    next.splice(to > from ? to - 1 : to, 0, b);
    change({ ...design, blocks: next });
  };
  const remove = (bid: string) => {
    change({ ...design, blocks: blocks.filter((b) => b.id !== bid) });
    if (selected === bid) setSelected(null);
  };
  const duplicate = (bid: string) => {
    const i = blocks.findIndex((b) => b.id === bid);
    if (i >= 0) insert({ ...structuredClone(blocks[i]), id: blockId() }, i + 1);
  };
  const updateBlock = (b: Block) => change({ ...design, blocks: blocks.map((x) => (x.id === b.id ? b : x)) });

  const start = (key: string) => {
    const p = presets.find((x) => x.key === key);
    if (!p || (blocks.length && !window.confirm(`Remplacer le contenu actuel par « ${p.label} » ?`))) return;
    change(structuredClone(p.design));
    if (!subject) setSubject(p.subject);
    if (!preheader) setPreheader(p.preheader);
    if (!name && p.key !== "vierge") setName(p.label);
    setSelected(null);
  };

  const save = async () => {
    if (!name.trim()) {
      setNotice({ ok: false, text: "Donnez un nom au design." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(id ? `${API}/${id}` : API, {
        method: id ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), subject: subject.trim(), preheader: preheader.trim(), design }),
      });
      const json = (await res.json().catch(() => ({}))) as { doc?: { id: number | string }; errors?: { message?: string }[] };
      if (!res.ok) throw new Error(json.errors?.[0]?.message ?? "Enregistrement impossible.");
      if (!id && json.doc) {
        setId(String(json.doc.id));
        window.history.replaceState(null, "", `?id=${json.doc.id}`);
      }
      setDirty(false);
      setNotice({ ok: true, text: "Design enregistré. Il est proposé dans les modèles de l'e-mail de masse." });
    } catch (e) {
      setNotice({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  /** Le design composé par Claude remplace le contenu, ou s'ajoute à la suite (sans second en-tête). */
  const applyGenerated = (g: Generated, mode: "replace" | "append") => {
    if (mode === "replace") {
      change({ theme: { ...design.theme, accent: g.design.theme.accent }, blocks: g.design.blocks });
      if (g.subject) setSubject(g.subject);
      if (g.preheader) setPreheader(g.preheader);
      if (g.name && !name.trim()) setName(g.name);
    } else {
      change({ ...design, blocks: [...blocks, ...g.design.blocks.filter((b) => b.type !== "header")] });
      if (g.subject && !subject.trim()) setSubject(g.subject);
      if (g.preheader && !preheader.trim()) setPreheader(g.preheader);
    }
    setSelected(null);
    setDialog(null);
    setNotice({ ok: true, text: `Design composé par Claude (${(g.costEur ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 3 })} €). Ajustez-le, puis enregistrez.` });
  };

  const destroy = async () => {
    if (!id || !window.confirm(`Supprimer définitivement le design « ${name} » ?`)) return;
    const res = await fetch(`${API}/${id}`, { method: "DELETE", credentials: "include" });
    if (!res.ok) return setNotice({ ok: false, text: "Suppression impossible." });
    setDirty(false);
    router.push(BACK);
  };

  // ── Glisser-déposer : un bloc neuf depuis la palette, ou un bloc déplacé dans l'e-mail.
  /** Où tomberait le bloc : avant ou après celui qu'on survole, selon la moitié. */
  const overBlock = (e: React.DragEvent, index: number) => {
    if (!drag.current) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    setDropAt(e.clientY < r.top + r.height / 2 ? index : index + 1);
  };
  const endDrag = () => {
    drag.current = null;
    setDropAt(null);
  };
  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    const d = drag.current;
    const at = dropAt ?? blocks.length;
    endDrag();
    if (d?.kind === "new") insert(newBlock(d.type), at);
    else if (d?.kind === "move") move(d.id, at);
  };
  const line = (i: number) => (dropAt === i ? <div className="ed-drop" aria-hidden /> : null);

  return (
    <div className="ed">
      <header className="ed-top">
        <a className="ed-link" href={BACK} onClick={(e) => dirty && !window.confirm("Quitter sans enregistrer ?") && e.preventDefault()}>
          ← E-mail de masse
        </a>
        <input className="ed-input ed-top__name" value={name} placeholder="Nom du design" onChange={(e) => (setName(e.target.value), touch())} />
        <select className="ed-input ed-top__start" value="" onChange={(e) => start(e.target.value)}>
          <option value="">Partir d&apos;un modèle…</option>
          {presets.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <Seg value={device} onChange={setDevice} options={[{ value: "desktop", label: "🖥️ Ordinateur" }, { value: "mobile", label: "📱 Mobile" }]} />
        <button type="button" className="ed-btn ed-btn--ai" onClick={() => setDialog("claude")}>
          ✨ Générer avec Claude
        </button>
        <button type="button" className="ed-btn" onClick={() => setDialog("preview")}>
          Aperçu
        </button>
        <button type="button" className="ed-btn ed-btn--primary" disabled={saving} onClick={() => void save()}>
          {saving ? "Enregistrement…" : dirty || !id ? "Enregistrer" : "Enregistré ✓"}
        </button>
      </header>
      {notice && <p className={`ed-notice${notice.ok ? " is-ok" : ""}`}>{notice.text}</p>}

      <div className="ed-main">
        {/* ── Palette et style ── */}
        <aside className="ed-side">
          <Seg value={tab} onChange={setTab} options={[{ value: "blocs", label: "Blocs" }, { value: "style", label: "Style" }]} />
          {tab === "blocs" ? (
            <>
              <p className="ed-field__hint">Glissez un bloc dans l&apos;e-mail, ou cliquez pour l&apos;ajouter sous le bloc sélectionné.</p>
              <div className="ed-palette">
                {BLOCK_CATALOG.map((c) => (
                  <button
                    key={c.type}
                    type="button"
                    className="ed-palette__item"
                    draggable
                    onDragStart={(e) => {
                      drag.current = { kind: "new", type: c.type };
                      e.dataTransfer.effectAllowed = "copy";
                      e.dataTransfer.setData("text/plain", c.type);
                    }}
                    onDragEnd={endDrag}
                    onClick={() => add(c.type)}
                    title={c.hint}
                  >
                    <span className="ed-palette__icon">{c.icon}</span>
                    <span className="ed-palette__label">{c.label}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <ThemeSettings theme={design.theme} update={(theme) => change({ ...design, theme })} />
          )}
        </aside>

        {/* ── L'e-mail ── */}
        <main
          className="ed-canvas"
          style={{ background: design.theme.background }}
          onClick={() => setSelected(null)}
          onDragOver={(e) => {
            if (!drag.current) return;
            e.preventDefault();
            if (e.target === e.currentTarget) setDropAt(blocks.length);
          }}
          onDrop={drop}
        >
          {/* Mobile : un écran de 375 px dans le boîtier de téléphone, avec les marges et les règles de l'e-mail envoyé. */}
          {device === "mobile" && <style>{mobileRules(".ed-phone-canvas")}</style>}
          <div className={device === "mobile" ? "ed-phone-canvas" : undefined} style={device === "mobile" ? { background: design.theme.background } : undefined}>
            <div className="ed-mail" style={{ borderRadius: radiusPx(design.theme.radii, "card") }} onClick={(e) => e.stopPropagation()}>
              {blocks.length === 0 && (
                <div className={`ed-empty${dropAt != null ? " is-over" : ""}`} onDragOver={(e) => (e.preventDefault(), setDropAt(0))} onDrop={drop}>
                  Glissez un premier bloc ici, ou choisissez « Partir d&apos;un modèle… » en haut.
                </div>
              )}
              {blocks.map((b, i) => {
                const meta = CATALOG.get(b.type);
                return (
                  <div key={b.id}>
                    {line(i)}
                    <div
                      className={`ed-block${selected === b.id ? " is-selected" : ""}`}
                      draggable
                      onDragStart={(e) => {
                        drag.current = { kind: "move", id: b.id };
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", b.id);
                      }}
                      onDragEnd={endDrag}
                      onDragOver={(e) => overBlock(e, i)}
                      onDrop={drop}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(b.id);
                      }}
                    >
                      <span className="ed-block__tag">
                        {meta?.icon} {meta?.label}
                      </span>
                      <div className="ed-block__tools" onClick={(e) => e.stopPropagation()}>
                        <button type="button" title="Monter" disabled={i === 0} onClick={() => move(b.id, i - 1)}>↑</button>
                        <button type="button" title="Descendre" disabled={i === blocks.length - 1} onClick={() => move(b.id, i + 2)}>↓</button>
                        <button type="button" title="Dupliquer" onClick={() => duplicate(b.id)}>⧉</button>
                        <button type="button" title="Supprimer" onClick={() => remove(b.id)}>🗑</button>
                      </div>
                      <BlockHtml block={b} theme={design.theme} />
                    </div>
                  </div>
                );
              })}
              {line(blocks.length)}
              <p className="ed-mail__foot">{FOOTER_ADDRESS} · Se désabonner — ajouté automatiquement</p>
            </div>
          </div>
        </main>

        {/* ── Réglages ── */}
        <aside className="ed-side ed-side--right">
          {current ? (
            <>
              <div className="ed-side__head">
                <strong>
                  {CATALOG.get(current.type)?.icon} {CATALOG.get(current.type)?.label}
                </strong>
                <button type="button" className="ed-link" onClick={() => setSelected(null)}>
                  Fermer
                </button>
              </div>
              <BlockSettings block={current} update={updateBlock} />
            </>
          ) : (
            <>
              <div className="ed-side__head">
                <strong>✉️ L&apos;e-mail</strong>
              </div>
              <Field label="Objet" hint="{{prenom}} accepté. Modifiable encore au moment d'envoyer.">
                <input className="ed-input" value={subject} onChange={(e) => (setSubject(e.target.value), touch())} />
              </Field>
              <Field label="Texte d'aperçu" hint="La ligne grise affichée après l'objet dans la boîte de réception.">
                <input className="ed-input" value={preheader} onChange={(e) => (setPreheader(e.target.value), touch())} />
              </Field>
              <p className="ed-field__hint">Cliquez sur un bloc de l&apos;e-mail pour le modifier.</p>
              {id && (
                <button type="button" className="ed-link ed-link--danger" onClick={() => void destroy()}>
                  Supprimer ce design
                </button>
              )}
            </>
          )}
        </aside>
      </div>

      {dialog === "claude" && <ClaudeDialog onDone={applyGenerated} onClose={() => setDialog(null)} />}
      {dialog === "preview" && <PreviewDialog design={design} subject={subject} preheader={preheader} onClose={() => setDialog(null)} />}
    </div>
  );
}
