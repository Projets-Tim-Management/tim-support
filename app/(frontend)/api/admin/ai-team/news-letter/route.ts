import { runNewsLetter } from "@/modules/ai-team/lib/news-letter";
import { runNowRoute } from "@/modules/ai-team/lib/run-now-route";

/** Préparer la lettre des nouveautés de Malo tout de suite (un brouillon de design, rien n'est envoyé). POST — réservé à la direction. */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const POST = runNowRoute((payload) => runNewsLetter(payload, { force: true }), "La lettre des nouveautés");
