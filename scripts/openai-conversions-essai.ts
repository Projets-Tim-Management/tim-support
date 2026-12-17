#!/usr/bin/env node
/**
 * Essai de l'envoi des conversions à ChatGPT Ads (modules/ads/lib/openai-conversions) :
 *
 *   npx tsx scripts/openai-conversions-essai.ts
 *
 * Fait contrôler par OpenAI une demande FICTIVE (`validate_only` : rien n'est enregistré, ni chez OpenAI ni dans la
 * base). Jamais les données d'un vrai prospect. Ne lit pas la base.
 *
 * Il faut, dans .env.local : OPENAI_ADS_CONVERSIONS_API_KEY, OPENAI_ADS_PIXEL_ID, OPENAI_ADS_CONVERSIONS_START.
 * La clé n'est jamais affichée.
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

const { validateFictive } = await import("@/modules/ads/lib/openai-conversions");

try {
  const { cfg, body } = await validateFictive(process.env);
  console.log(`OpenAI accepte la demande fictive (validate_only, rien d'enregistré). Pixel ${cfg.pixelId}, début des envois ${new Date(cfg.startAt).toISOString()}.`);
  // Le corps envoyé, pour vérifier qu'il ne contient que ce qui est prévu (l'e-mail est celui, fictif, d'essai, haché).
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
