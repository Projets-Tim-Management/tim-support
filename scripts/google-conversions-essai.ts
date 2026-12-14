#!/usr/bin/env node
/**
 * Essai des conversions renvoyées à Google Ads (modules/ads/lib/google-conversions) :
 *
 *   npx tsx scripts/google-conversions-essai.ts            # Google VÉRIFIE les conversions dues (validateOnly), rien n'est enregistré
 *   npx tsx scripts/google-conversions-essai.ts --envoyer  # les envoie pour de bon et les note (comme le cron de production)
 *
 * Il faut, dans .env.local : GSC_SERVICE_ACCOUNT_JSON, GOOGLE_ADS_CUSTOMER_ID, GOOGLE_ADS_CONV_QUALIFIED_ID,
 * GOOGLE_ADS_CONV_WON_ID, et la base de production. Aucune clé n'est affichée.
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
const { sendGoogleConversions } = await import("@/modules/ads/lib/google-conversions");

const send = process.argv.includes("--envoyer");
const payload = await getPayload({ config });
const env = send ? { ...process.env, GOOGLE_ADS_CONV_OUTSIDE_PRODUCTION: "1" } : process.env;
const r = await sendGoogleConversions(payload, { env, validateOnly: !send });
if (!r.active) console.log("Inactif : une variable manque (compte ou identifiants des deux actions de conversion).");
console.log(`${send ? "Envoyées" : "Valides"} : ${r.sent} · écartées : ${r.skipped} · refusées : ${r.failed}`);
for (const d of r.details) console.log(" -", d);
process.exit(0);
