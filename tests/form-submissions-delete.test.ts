import type { CollectionBeforeDeleteHook, Field } from "payload";
import { describe, expect, it, vi } from "vitest";

import { AdConversions } from "@/modules/ads/collections/AdConversions";
import { GoogleAdsConversions } from "@/modules/ads/collections/GoogleAdsConversions";
import { OpenAiAdsConversions } from "@/modules/ads/collections/OpenAiAdsConversions";
import { CONVERSION_JOURNALS, FormSubmissions } from "@/modules/forms/collections/FormSubmissions";

const submissionField = (fields: Field[]) =>
  fields.find((f) => "name" in f && f.name === "submission") as { required?: boolean; relationTo?: string } | undefined;

describe("supprimer une soumission", () => {
  it("emporte ses lignes dans les trois journaux de conversions, dans la même transaction", async () => {
    const del = vi.fn().mockResolvedValue({ docs: [] });
    const req = { payload: { delete: del } };
    const hook = FormSubmissions.hooks?.beforeDelete?.[0] as CollectionBeforeDeleteHook;
    await hook({ id: 42, req } as unknown as Parameters<CollectionBeforeDeleteHook>[0]);
    expect(del.mock.calls.map(([a]) => a.collection)).toEqual(["ad-conversions", "google-ads-conversions", "openai-ads-conversions"]);
    for (const [a] of del.mock.calls) expect(a).toMatchObject({ where: { submission: { equals: 42 } }, overrideAccess: true, req });
  });

  it("couvre chaque journal dont la soumission est obligatoire (NOT NULL + ON DELETE SET NULL)", () => {
    const journals = [AdConversions, GoogleAdsConversions, OpenAiAdsConversions];
    for (const c of journals) expect(submissionField(c.fields), c.slug).toMatchObject({ required: true, relationTo: "form-submissions" });
    expect([...CONVERSION_JOURNALS].sort()).toEqual(journals.map((c) => c.slug).sort());
  });
});
