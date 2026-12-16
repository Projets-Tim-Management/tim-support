import type { Payload } from "payload";

type ContactLike = { firstName?: string | null; email?: string | null };

/**
 * Le prénom du DESTINATAIRE d'une relance : celui du contact de la fiche qui porte son adresse.
 *
 * Avant le 16/12/2026, on prenait « le premier contact de la fiche », sans tri : le dernier créé. Sur une fiche où le
 * client a déclaré ses utilisateurs, c'est un compagnon ; Christelle Latour (Aralia) a reçu « Bonjour Mario ». Un
 * prénom qui n'est pas le sien est pire que pas de prénom : sans contact à cette adresse, « Bonjour, ». Pur.
 */
export function recipientFirstName(contacts: readonly ContactLike[], email: string | null | undefined): string | undefined {
  const to = email?.trim().toLowerCase();
  if (!to) return undefined;
  const own = contacts.find((c) => c.email?.trim().toLowerCase() === to && c.firstName?.trim());
  return own?.firstName?.trim() || undefined;
}

/** Les contacts de la fiche, puis le prénom de celui qui reçoit l'e-mail (voir recipientFirstName). */
export async function loadRecipientFirstName(payload: Payload, client: unknown, email: string | null | undefined): Promise<string | undefined> {
  const id = client && typeof client === "object" ? (client as { id?: unknown }).id : client;
  if (id == null || !email?.trim()) return undefined;
  const res = await payload
    .find({
      collection: "client-contacts",
      where: { client: { equals: id } },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { firstName: true, email: true },
    })
    .catch(() => null);
  return recipientFirstName((res?.docs ?? []) as ContactLike[], email);
}
