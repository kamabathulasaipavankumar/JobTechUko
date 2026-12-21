import { ApplicationEmailSchema, type ApplicationEmail } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user-1", email: null }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

const { deleteApplicationEmail, readApplicationEmail, saveApplicationEmail } = await import("./email-actions");

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const CREATED = "2026-12-17T10:00:00.000Z";
const stored: ApplicationEmail = ApplicationEmailSchema.parse({
  v: 1,
  jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c",
  to: "careers@example-systems.example",
  subject: "Application for Backend Developer - Ananya Iyer",
  body: "Dear Hiring Manager,\n\nI am applying for the Backend Developer role.",
  includePhone: true,
  source: "template",
  templateReason: "chosen",
  createdAt: CREATED,
  editedAt: null,
});
const edit = { to: "hr@other.example", subject: "Application for Backend Developer", body: "Dear Hiring Manager,\n\nMy own words.", includePhone: false };
const update = () => fake.queries.find((q) => q.ops.some(([m]) => m === "update"));
const REPLACED = { ok: false, error: "This draft was replaced by a newer one. Reload the page to see it.", code: "replaced" };

beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("saveApplicationEmail", () => {
  it("saves the student's edits on the draft they edited, keeping its job, source and createdAt", async () => {
    fake.respond({ data: { application_email: stored } }, { data: [{ id: ID }] });
    const result = await saveApplicationEmail(ID, CREATED, edit);
    expect(result).toMatchObject({ ok: true, savedAt: expect.any(String) });
    const [payload] = fake.op(update(), "update") as [{ application_email: ApplicationEmail }];
    expect(Object.keys(payload)).toEqual(["application_email"]);
    expect(payload.application_email).toEqual({ ...stored, ...edit, editedAt: (result as { savedAt: string }).savedAt });
    // Conditional on the draft's createdAt, and on the user's own row.
    expect(update()!.ops).toContainEqual(["eq", "application_email->>createdAt", CREATED]);
    expect(update()!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("an empty To clears the recipient", async () => {
    fake.respond({ data: { application_email: stored } }, { data: [{ id: ID }] });
    await saveApplicationEmail(ID, CREATED, { ...edit, to: "" });
    expect((fake.op(update(), "update")![0] as { application_email: ApplicationEmail }).application_email.to).toBeNull();
  });

  it("refuses to overwrite a newer draft (another tab, Draft again)", async () => {
    fake.respond({ data: { application_email: { ...stored, createdAt: "2026-12-17T11:00:00.000Z" } } });
    expect(await saveApplicationEmail(ID, CREATED, edit)).toEqual(REPLACED);
    expect(update()).toBeUndefined();
  });

  it("refuses when the draft was deleted, or replaced between the read and the write", async () => {
    fake.respond({ data: { application_email: null } });
    expect(await saveApplicationEmail(ID, CREATED, edit)).toEqual(REPLACED);
    fake.respond({ data: { application_email: stored } }, { data: [] });
    expect(await saveApplicationEmail(ID, CREATED, edit)).toEqual(REPLACED);
  });

  it.each([
    ["a bad address", { ...edit, to: "not an email" }, "Check the email address in “To”."],
    ["a two-line subject", { ...edit, subject: "Hi\nBcc: x@y.example" }, "Write a subject on one line."],
    ["an empty body", { ...edit, body: "  " }, "Write the email before saving."],
  ])("refuses %s without touching the database", async (_label, bad, error) => {
    expect(await saveApplicationEmail(ID, CREATED, bad)).toEqual({ ok: false, error });
    expect(fake.queries).toHaveLength(0);
  });
});

describe("deleteApplicationEmail", () => {
  it("clears only the draft column of the draft being looked at", async () => {
    fake.respond({ data: [{ id: ID }] });
    expect(await deleteApplicationEmail(ID, CREATED)).toEqual({ ok: true });
    expect(fake.op(update(), "update")).toEqual([{ application_email: null }]);
    expect(update()!.ops).toContainEqual(["eq", "application_email->>createdAt", CREATED]);
  });

  it("is fine when it was already deleted, and keeps a newer draft", async () => {
    fake.respond({ data: [] }, { data: { application_email: null } });
    expect(await deleteApplicationEmail(ID, CREATED)).toEqual({ ok: true });
    fake.respond({ data: [] }, { data: { application_email: { ...stored, createdAt: "2026-12-17T11:00:00.000Z" } } });
    expect(await deleteApplicationEmail(ID, CREATED)).toEqual(REPLACED);
  });
});

describe("readApplicationEmail (after a Cancel)", () => {
  it("returns the stored draft, from the user's own row, reading only the column", async () => {
    fake.respond({ data: { application_email: stored } });
    expect(await readApplicationEmail(ID)).toEqual({ ok: true, draft: stored });
    expect(fake.queries[0]!.ops).toContainEqual(["select", "application_email"]);
    expect(fake.queries[0]!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("no draft (or one that doesn't parse) reads as null", async () => {
    fake.respond({ data: { application_email: null } });
    expect(await readApplicationEmail(ID)).toEqual({ ok: true, draft: null });
    fake.respond({ data: { application_email: { v: 1, body: "x" } } });
    expect(await readApplicationEmail(ID)).toEqual({ ok: true, draft: null });
  });

  it("a read error says to reload, and a foreign id is not found", async () => {
    fake.respond({ data: null, error: { code: "500", message: "boom" } });
    expect(await readApplicationEmail(ID)).toMatchObject({ ok: false, error: expect.stringContaining("Reload") });
    expect(await readApplicationEmail("not-an-id")).toMatchObject({ ok: false });
  });
});
