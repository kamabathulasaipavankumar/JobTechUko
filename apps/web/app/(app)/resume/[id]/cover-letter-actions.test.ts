import { CoverLetterSchema, type CoverLetter } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user-1", email: null }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

const { deleteCoverLetter, readCoverLetter, saveCoverLetter } = await import("./cover-letter-actions");

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const CREATED = "2026-12-17T10:00:00.000Z";
const stored: CoverLetter = CoverLetterSchema.parse({
  v: 1,
  jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c",
  paragraphs: ["Opening.", "Evidence.", "Closing."],
  source: "template",
  templateReason: "chosen",
  createdAt: CREATED,
  editedAt: null,
});
const edit = { paragraphs: ["New opening.", "New evidence.", "New close."] };
const update = () => fake.queries.find((q) => q.ops.some(([m]) => m === "update"));
const REPLACED = { ok: false, error: "This draft was replaced by a newer one. Reload the page to see it.", code: "replaced" };

beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("saveCoverLetter", () => {
  it("saves the student's edits on the draft they edited, keeping its job, source and createdAt", async () => {
    fake.respond({ data: { cover_letter: stored } }, { data: [{ id: ID }] });
    const result = await saveCoverLetter(ID, CREATED, edit);
    expect(result).toMatchObject({ ok: true, savedAt: expect.any(String) });
    const [payload] = fake.op(update(), "update") as [{ cover_letter: CoverLetter }];
    expect(Object.keys(payload)).toEqual(["cover_letter"]);
    expect(payload.cover_letter).toEqual({ ...stored, ...edit, editedAt: (result as { savedAt: string }).savedAt });
    // Conditional on the draft's createdAt, and on the user's own row.
    expect(update()!.ops).toContainEqual(["eq", "cover_letter->>createdAt", CREATED]);
    expect(update()!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("rejects oversized edits before writing", async () => {
    fake.respond({ data: { cover_letter: stored } });
    expect(await saveCoverLetter(ID, CREATED, { paragraphs: ["A".repeat(16384), "B", "C"] })).toMatchObject({ ok: false });
    expect(update()).toBeUndefined();
  });

  it("refuses to overwrite a newer draft (another tab, Draft again)", async () => {
    fake.respond({ data: { cover_letter: { ...stored, createdAt: "2026-12-17T11:00:00.000Z" } } });
    expect(await saveCoverLetter(ID, CREATED, edit)).toEqual(REPLACED);
    expect(update()).toBeUndefined();
  });

  it("refuses when the draft was deleted, or replaced between the read and the write", async () => {
    fake.respond({ data: { cover_letter: null } });
    expect(await saveCoverLetter(ID, CREATED, edit)).toEqual(REPLACED);
    fake.respond({ data: { cover_letter: stored } }, { data: [] });
    expect(await saveCoverLetter(ID, CREATED, edit)).toEqual(REPLACED);
  });

  it.each([
    { paragraphs: ["", "B", "C"] }, { paragraphs: ["A", "B"] }, { ...edit, source: "ai" },
  ])("refuses invalid edits before reading", async bad => {
    expect(await saveCoverLetter(ID, CREATED, bad)).toMatchObject({ ok: false });
    expect(fake.queries).toHaveLength(0);
  });
});

describe("deleteCoverLetter", () => {
  it("clears only the draft column of the draft being looked at", async () => {
    fake.respond({ data: [{ id: ID }] });
    expect(await deleteCoverLetter(ID, CREATED)).toEqual({ ok: true });
    expect(fake.op(update(), "update")).toEqual([{ cover_letter: null }]);
    expect(update()!.ops).toContainEqual(["eq", "cover_letter->>createdAt", CREATED]);
  });

  it("is fine when it was already deleted, and keeps a newer draft", async () => {
    fake.respond({ data: [] }, { data: { cover_letter: null } });
    expect(await deleteCoverLetter(ID, CREATED)).toEqual({ ok: true });
    fake.respond({ data: [] }, { data: { cover_letter: { ...stored, createdAt: "2026-12-17T11:00:00.000Z" } } });
    expect(await deleteCoverLetter(ID, CREATED)).toEqual(REPLACED);
  });
});

describe("readCoverLetter (after a Cancel)", () => {
  it("returns the stored draft, from the user's own row, reading only the column", async () => {
    fake.respond({ data: { cover_letter: stored } });
    expect(await readCoverLetter(ID)).toEqual({ ok: true, draft: stored });
    expect(fake.queries[0]!.ops).toContainEqual(["select", "cover_letter"]);
    expect(fake.queries[0]!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("no draft (or one that doesn't parse) reads as null", async () => {
    fake.respond({ data: { cover_letter: null } });
    expect(await readCoverLetter(ID)).toEqual({ ok: true, draft: null });
    fake.respond({ data: { cover_letter: { v: 1, body: "x" } } });
    expect(await readCoverLetter(ID)).toEqual({ ok: true, draft: null });
  });

  it("a read error says to reload, and a foreign id is not found", async () => {
    fake.respond({ data: null, error: { code: "500", message: "boom" } });
    expect(await readCoverLetter(ID)).toMatchObject({ ok: false, error: expect.stringContaining("Reload") });
    expect(await readCoverLetter("not-an-id")).toMatchObject({ ok: false });
  });
});
