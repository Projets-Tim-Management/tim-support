import type { Payload } from "payload";

import { firstStartableMonday, leadDaysOf } from "@/modules/marketing/lib/journey";
import { mondaysFrom } from "@/modules/partner/lib/test-start";

/**
 * Les lundis qu'on peut proposer AUJOURD'HUI : à partir du premier qui laisse le
 * délai de préparation du parcours « phase de test » (le même calcul que la
 * fenêtre de démarrage, qui refuserait sinon la date choisie par le client).
 */
export async function startableMondays(payload: Payload): Promise<string[]> {
  const journey = await payload
    .find({ collection: "marketing-journeys", where: { key: { equals: "phase-de-test" } }, limit: 1, depth: 0, overrideAccess: true })
    .catch(() => null);
  const steps = ((journey?.docs[0] as { steps?: unknown[] } | undefined)?.steps ?? []) as Parameters<typeof leadDaysOf>[0];
  return mondaysFrom(firstStartableMonday(leadDaysOf(steps)));
}
