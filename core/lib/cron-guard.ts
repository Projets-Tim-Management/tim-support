import { NextResponse } from "next/server";

/**
 * La porte des routes /api/cron/* : Vercel Cron envoie
 * « Authorization: Bearer <CRON_SECRET> ». Sans secret configuré, tout est
 * refusé (une route de cron ouverte à tous enverrait des e-mails ou des
 * dépenses à la demande de n'importe qui).
 *
 * Renvoie la réponse 401 à rendre telle quelle, ou null si l'appel est permis.
 */
export function cronGuard(req: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

/**
 * Le pas des réveils fréquents (équipe IA, publication Meta) : toutes les
 * 5 minutes dans vercel.json depuis le 01/12/2026 — chaque minute sollicitait
 * Vercel et la base pour presque rien.
 */
export const TICK_MINUTES = 5;

/**
 * Ce réveil ouvre-t-il un créneau de `every` minutes (10, 15, 30, 60) ? La
 * minute est ramenée au pas du réveil : un réveil parti avec un peu de retard
 * (10 h 16 pour 10 h 15) garde son créneau au lieu de le sauter. Pure.
 */
export const onSlot = (now: Date, every: number): boolean => {
  const m = now.getUTCMinutes();
  return (m - (m % TICK_MINUTES)) % every === 0;
};
