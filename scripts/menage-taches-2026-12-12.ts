#!/usr/bin/env node
/**
 * Ménage de « Mes tâches » du 12/12/2026, à la mise en place du plafond (2 tâches par chef et par semaine) :
 *
 *   npx tsx scripts/menage-taches-2026-12-12.ts             # montre ce qui serait fait, ne change rien
 *   npx tsx scripts/menage-taches-2026-12-12.ts --appliquer # le fait
 *
 *  - les appels de Jordan au cas par cas partent sur la fiche du CRM (lib/crm-handoff), puis sont retirés ;
 *  - Mark garde 2 tâches (l'import des conversions Google, la décision sur la page pointage et la campagne Meta) ;
 *  - Sergey garde ses 2 demandes ; son objectif reporté est abandonné.
 * Rien n'est effacé : une tâche retirée se remet depuis « Mes tâches › Retirées ».
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectDir = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const line of readFileSync(join(projectDir, ".env.local"), "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  process.env[m[1]] = v;
}

const { getPayload } = await import("payload");
const { default: config } = await import("@payload-config");
const { handOffToCrm } = await import("@/modules/ai-team/lib/crm-handoff");

const apply = process.argv.includes("--appliquer");
const payload = await getPayload({ config });
const now = new Date();
const MARK = "Ménage du 12/12/2026 (plafond de 2 tâches par chef et par semaine)";

/** Les appels au cas par cas de Jordan : vers la fiche du CRM. */
const TO_CRM = [61, 63, 64, 66];
/** Ce qui sort de « Mes tâches », avec la raison. */
const RETIRE: Record<number, string> = {
  19: "recommandation du 16/11, dépassée par les revues suivantes.",
  20: "recommandation du 16/11, reprise sous un autre angle le 07/12 (r71).",
  21: "recommandation du 16/11 ; Mark la reprendra si elle compte encore.",
  41: "même sujet que la question gardée sur la page pointage (r69).",
  42: "même sujet que la question gardée sur la page pointage (r69).",
  56: "même sujet que la question gardée sur la page pointage (r69) ; la page a changé avec le nouveau site du 11/12.",
  58: "test secondaire : Mark le reproposera s'il reste parmi ses 2 priorités.",
  59: "arbitrage de budget : Mark le reproposera s'il reste parmi ses 2 priorités.",
  71: "Mark le reproposera s'il reste parmi ses 2 priorités.",
};
const DROP_OBJECTIVES: Record<number, string> = { 12: "objectif reporté du 23/11 ; Sergey le reprendra s'il reste parmi ses 2 priorités." };

type Raw = Record<string, unknown>;
const lines: string[] = [];

for (const id of TO_CRM) {
  const r = (await payload.findByID({ collection: "ai-team-requests", id, depth: 0, overrideAccess: true }).catch(() => null)) as Raw | null;
  if (!r || r.status !== "ouverte") {
    lines.push(`r${id} : déjà close, rien à faire.`);
    continue;
  }
  const steps = (Array.isArray(r.steps) ? r.steps : []).map((s) => String((s as Raw).text ?? s)).filter(Boolean);
  if (!apply) {
    lines.push(`r${id} → fiche du CRM (${String(r.url)}) puis retirée : ${String(r.title)}`);
    continue;
  }
  const res = await handOffToCrm(payload, { url: String(r.url ?? ""), title: String(r.title), why: String(r.why ?? ""), steps, from: "Jordan" }, now);
  await payload.update({ collection: "ai-team-requests", id, data: { status: "retiree", closedAt: now.toISOString(), answer: `${MARK} : ${res === "posee" ? "posée comme tâche sur la fiche du CRM" : res === "deja-prevue" ? "la fiche du CRM avait déjà une tâche ouverte" : "pas de fiche client, rien n'est posé"}.` } as never, overrideAccess: true });
  lines.push(`r${id} : ${res} — ${String(r.title)}`);
}

for (const [id, why] of Object.entries(RETIRE)) {
  const r = (await payload.findByID({ collection: "ai-team-requests", id: Number(id), depth: 0, overrideAccess: true }).catch(() => null)) as Raw | null;
  if (!r || r.status !== "ouverte") {
    lines.push(`r${id} : déjà close.`);
    continue;
  }
  if (apply) await payload.update({ collection: "ai-team-requests", id: Number(id), data: { status: "retiree", closedAt: now.toISOString(), answer: `${MARK} : ${why}` } as never, overrideAccess: true });
  lines.push(`r${id} retirée : ${String(r.title)}`);
}

for (const [id, why] of Object.entries(DROP_OBJECTIVES)) {
  const o = (await payload.findByID({ collection: "ai-team-objectives", id: Number(id), depth: 0, overrideAccess: true }).catch(() => null)) as Raw | null;
  if (!o || o.status !== "a-faire") {
    lines.push(`o${id} : déjà close.`);
    continue;
  }
  if (apply) await payload.update({ collection: "ai-team-objectives", id: Number(id), data: { status: "abandonne", closedAt: now.toISOString(), verdict: `${MARK} : ${why}` } as never, overrideAccess: true });
  lines.push(`o${id} abandonné : ${String(o.title)}`);
}

console.log(`${apply ? "FAIT" : "SIMULATION (ajoutez --appliquer)"}\n${lines.join("\n")}`);
process.exit(0);
