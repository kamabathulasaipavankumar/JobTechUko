import { CARD_VERSION, ResumeSchema, experiencedResume, sampleResume } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();
const refresh = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => refresh() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getCurrentUser: async () => ({ id: "user-1", email: "asha@example.com" }),
  getProfile: (await import("@/test/current-profile")).currentProfile,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

const { createResume, deleteResume, duplicateResume } = await import("./actions");

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const resume = ResumeSchema.parse(sampleResume);
resume.meta.sectionOrder.reverse(); // Copies must retain a custom order.

beforeEach(() => {
  fake.reset();
  refresh.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("createResume", () => {
  const inserted = () => (fake.op(fake.queries.at(-1), "insert") as [Record<string, unknown>])[0];

  it("starts a first resume education-first (First Step) by default", async () => {
    fake.respond({ data: { id: "new-id" } });
    await expect(createResume()).rejects.toThrow("redirect:/resume/new-id");
    const row = inserted();
    const data = ResumeSchema.parse(row.data);
    expect(row.template_id).toBe("first-step");
    expect(data.meta.sectionOrder.slice(0, 2)).toEqual(["summary", "education"]);
  });

  it("starts an experienced resume with Summary, then Experience (Professional), and no content", async () => {
    fake.respond({ data: { id: "new-id" } });
    await expect(createResume(undefined, "experienced")).rejects.toThrow("redirect:/resume/new-id");
    const row = inserted();
    const data = ResumeSchema.parse(row.data);
    expect(row.template_id).toBe("professional");
    expect(data.meta.sectionOrder.slice(0, 2)).toEqual(["summary", "experience"]);
    expect(data.experience).toEqual([]);
    expect(data.summary).toBeUndefined();
  });

  it("refuses an unknown start before touching the database", async () => {
    expect(await createResume(undefined, "senior")).toEqual({ ok: false, error: "Something went wrong. Please try again." });
    expect(fake.queries).toHaveLength(0);
  });
});

describe("duplicateResume", () => {
  it("copies the owner's resume with a fresh card and the same page breaks", async () => {
    const breaks = { key: "1:abc", breaks: [] };
    fake.respond(
      { data: { title: "Backend", data: resume, template_id: "classic", ats_score: 90, card: null, page_breaks: breaks } },
      { data: { id: "new-id" } },
    );
    const result = await duplicateResume(ID);
    expect(result).toEqual({ ok: true, id: "new-id" });

    const [read, insert] = fake.queries;
    expect(read!.ops).toContainEqual(["eq", "id", ID]);
    expect(read!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    const [row] = fake.op(insert, "insert") as [Record<string, unknown>];
    expect(row).toMatchObject({
      user_id: "user-1",
      title: "Copy of Backend",
      data: resume,
      template_id: "classic",
      page_breaks: breaks,
    });
    expect((row.card as { v: number }).v).toBe(CARD_VERSION);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps every entry's type of work (a duplicate never resets one to Internship)", async () => {
    const worked = ResumeSchema.parse(experiencedResume);
    fake.respond(
      { data: { title: "Backend", data: worked, template_id: "professional", ats_score: 80, card: null, page_breaks: null } },
      { data: { id: "copy" } },
    );
    await duplicateResume(ID);
    const [row] = fake.op(fake.queries[1], "insert") as [Record<string, unknown>];
    const types = (row.data as typeof worked).experience.map((e) => e.type);
    expect(types).toEqual(["full_time", "full_time"]);
  });

  it("copies the stored card as-is when the data can't be read", async () => {
    const card = { v: 0, strength: 10 };
    fake.respond(
      { data: { title: "Old", data: { broken: true }, template_id: "modern", ats_score: 12, card, page_breaks: null } },
      { data: { id: "copy" } },
    );
    await duplicateResume(ID);
    const [row] = fake.op(fake.queries[1], "insert") as [Record<string, unknown>];
    expect(row).toMatchObject({ data: { broken: true }, card, template_id: "modern", ats_score: 12 });
  });

  it("refuses an invalid id without touching the database", async () => {
    expect(await duplicateResume("not-a-uuid")).toMatchObject({ ok: false });
    expect(fake.queries).toHaveLength(0);
  });

  it("a missing (or someone else's) resume is not found, and nothing is inserted", async () => {
    fake.respond({ data: null });
    expect(await duplicateResume(ID)).toEqual({ ok: false, error: "Resume not found. It may have been deleted." });
    expect(fake.queries).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("explains the 50-resume limit", async () => {
    fake.respond(
      { data: { title: "A", data: resume, template_id: "classic", ats_score: 90, card: null, page_breaks: null } },
      { error: { code: "P0001", message: "Resume limit reached (50 per account)" } },
    );
    const result = await duplicateResume(ID);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("50 base resumes") });
  });
});

describe("deleteResume", () => {
  it("deletes only the owner's row and refreshes", async () => {
    fake.respond({ data: [{ id: ID }] });
    expect(await deleteResume(ID)).toEqual({ ok: true });
    const [del] = fake.queries;
    expect(del!.ops.map(([m]) => m)).toContain("delete");
    expect(del!.ops).toContainEqual(["eq", "id", ID]);
    expect(del!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("skips the refresh when the student has already navigated away", async () => {
    fake.respond({ data: [{ id: ID }] });
    expect(await deleteResume(ID, { refresh: false })).toEqual({ ok: true });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("reports a resume that's already gone", async () => {
    fake.respond({ data: [] });
    expect(await deleteResume(ID)).toEqual({ ok: false, error: "Resume not found. It may have been deleted." });
  });

  it("shows a generic message on a database error (never the raw error)", async () => {
    fake.respond({ error: { code: "08006", message: "connection failure at 10.0.0.1" } });
    const result = await deleteResume(ID);
    expect(result).toEqual({ ok: false, error: "Something went wrong. Please try again." });
  });

  const JOB = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";

  it("a tailored copy's job is deleted with it when no other resume uses the job", async () => {
    fake.respond({ data: [{ id: ID, job_id: JOB }] }, { count: 0 }, {});
    expect(await deleteResume(ID)).toEqual({ ok: true });
    const [, count, del] = fake.queries;
    expect(count!.table).toBe("resumes");
    expect(count!.ops).toContainEqual(["eq", "job_id", JOB]);
    expect(count!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    expect(del!.table).toBe("jobs");
    expect(del!.ops.map(([m]) => m)).toContain("delete");
    expect(del!.ops).toContainEqual(["eq", "id", JOB]);
    expect(del!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("keeps the job while another resume still uses it", async () => {
    fake.respond({ data: [{ id: ID, job_id: JOB }] }, { count: 1 });
    expect(await deleteResume(ID)).toEqual({ ok: true });
    expect(fake.queries.map((q) => q.table)).toEqual(["resumes", "resumes"]);
  });

  it("a base resume deletes nothing else", async () => {
    fake.respond({ data: [{ id: ID, job_id: null }] });
    expect(await deleteResume(ID)).toEqual({ ok: true });
    expect(fake.queries).toHaveLength(1);
  });
});

it("refreshes the gate and does no database work when consent is missing", async () => {
  const auth = await import("@/lib/auth");
  const profile = vi.spyOn(auth, "readProfile").mockResolvedValueOnce({
    consentVersion: null, fullName: null, gettingStartedDismissedAt: null,
  });
  try {
    expect(await duplicateResume(ID)).toMatchObject({ ok: false, reason: "consent_required" });
    expect(refresh).toHaveBeenCalledOnce();
    expect(fake.queries).toHaveLength(0);
  } finally {
    profile.mockRestore();
  }
});
