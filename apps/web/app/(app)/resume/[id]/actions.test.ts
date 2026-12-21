import { CARD_VERSION, ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { countResumeBlocks, layoutKey } from "@jobtechuko/templates";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("notFound"); } }));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user-1", email: null }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

const { savePageBreaks, saveResumeData } = await import("./actions");

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const resume = ResumeSchema.parse(sampleResume);
const blocks = countResumeBlocks(resume);
const payload = () => fake.op(fake.queries.find((q) => q.ops.some(([m]) => m === "update")), "update")![0] as Record<string, unknown>;

beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("saveResumeData", () => {
  it("saves the data with its card, and the breaks under the key computed on the server", async () => {
    fake.respond({ data: [{ updated_at: "2026-12-09T10:00:00Z" }] });
    expect(await saveResumeData(ID, resume, [blocks - 1])).toEqual({ ok: true, savedAt: "2026-12-09T10:00:00Z" });
    const row = payload();
    expect((row.card as { v: number }).v).toBe(CARD_VERSION);
    expect(row.template_id).toBe("classic");
    expect(row.page_breaks).toEqual({ key: layoutKey(resume), breaks: [blocks - 1] });
  });

  it("stores [] for a 1-page resume", async () => {
    fake.respond({ data: [{ updated_at: "t" }] });
    await saveResumeData(ID, resume, []);
    expect(payload().page_breaks).toEqual({ key: layoutKey(resume), breaks: [] });
  });

  it.each([
    ["at the block count", () => [blocks]],
    ["unordered", () => [3, 2]],
    ["not numbers", () => ["2"]],
    ["not an array", () => "2"],
  ])("still saves the data but ignores breaks %s", async (_label, breaks) => {
    fake.respond({ data: [{ updated_at: "t" }] });
    expect(await saveResumeData(ID, resume, breaks())).toMatchObject({ ok: true });
    expect(payload()).not.toHaveProperty("page_breaks");
  });

  it("leaves the stored breaks alone when none are sent", async () => {
    fake.respond({ data: [{ updated_at: "t" }] });
    await saveResumeData(ID, resume);
    expect(payload()).not.toHaveProperty("page_breaks");
  });
});

describe("savePageBreaks", () => {
  it("stores breaks for the saved row's layout", async () => {
    fake.respond({ data: { data: resume } }, {});
    expect(await savePageBreaks(ID, layoutKey(resume), [blocks - 1])).toBe(true);
    expect(payload()).toEqual({ page_breaks: { key: layoutKey(resume), breaks: [blocks - 1] } });
    expect(fake.queries[1]!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("refuses breaks measured on another layout (a newer save landed)", async () => {
    fake.respond({ data: { data: resume } });
    expect(await savePageBreaks(ID, "1:older", [2])).toBe(false);
    expect(fake.queries).toHaveLength(1);
  });

  it("refuses breaks that don't fit the resume", async () => {
    fake.respond({ data: { data: resume } });
    expect(await savePageBreaks(ID, layoutKey(resume), [blocks + 5])).toBe(false);
    expect(fake.queries).toHaveLength(1);
  });
});
