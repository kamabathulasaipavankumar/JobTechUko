import { ORIGINAL_LAYOUT_SAMPLE, ResumeSchema, sampleResume, type Resume } from "@jobtechuko/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user-1", email: "asha@example.com" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));
vi.mock("@/lib/ai/ledger", () => ({
  saveReviewed: (_u: string, _f: string, _id: string | undefined, insert: () => unknown) => insert(),
  rejectReview: async () => undefined,
}));

const { createImportedResume } = await import("./actions");

const base = ResumeSchema.parse(sampleResume);
const imported = {
  ...base,
  meta: { ...base.meta, templateId: "first-step" as const, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } },
};

beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

async function create(template: string) {
  fake.respond({ data: { id: "new-id" } });
  await expect(createImportedResume({ title: "Imported", template, data: imported })).rejects.toThrow("redirect:/resume/new-id");
  const [row] = fake.op(fake.queries[0], "insert") as [{ data: Resume; template_id: string }];
  return row;
}

it('creates the resume in "Your original layout" when that was chosen', async () => {
  const row = await create("original");
  expect(row.data.meta.style?.useOriginalLayout).toBe(true);
  expect(row.data.meta.style?.originalLayout).toEqual(imported.meta.style.originalLayout);
  expect(row.data.meta.templateId).toBe("first-step");
  expect(row.data.meta.sectionOrder.slice(0, 5)).toEqual(ORIGINAL_LAYOUT_SAMPLE.options.sectionOrder);
  expect(row.template_id).toBe("first-step");
});

it("keeps the detected profile when another template is chosen", async () => {
  const row = await create("classic");
  expect(row.data.meta.templateId).toBe("classic");
  expect(row.data.meta.style?.useOriginalLayout).toBeUndefined();
  expect(row.data.meta.style?.originalLayout).toEqual(imported.meta.style.originalLayout);
});

it("refuses an unknown template", async () => {
  expect(await createImportedResume({ title: "Imported", template: "fancy", data: imported })).toMatchObject({ ok: false });
  expect(fake.queries).toHaveLength(0);
});
