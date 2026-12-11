import {
  CARD_VERSION,
  ResumeSchema,
  buildResumeCard,
  parseDashboardQuery,
  RESUME_LIST_SELECT,
  sampleResume,
  weakSampleResume,
} from "@jobtechuko/shared";
import { layoutKey } from "@jobtechuko/templates";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const fake = createFakeSupabase();

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("notFound"); } }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => ({ id: "user-1", email: null }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fake.client }));

const { getDashboardStats, listResumes } = await import("./resumes");

const strong = ResumeSchema.parse(sampleResume);
const weak = ResumeSchema.parse(weakSampleResume);
const current = buildResumeCard(strong, layoutKey(strong));
const row = (id: string, card: unknown, page_breaks: unknown = null) => ({
  id,
  title: `Resume ${id}`,
  updated_at: "2026-12-09T10:00:00Z",
  ats_score: 80,
  card,
  page_breaks,
});

beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("listResumes", () => {
  it("rebuilds missing and older-version cards from data, writes them back, and leaves current ones alone", async () => {
    fake.respond(
      { data: [row("a", current, { key: current.layoutKey, breaks: [] }), row("b", { ...current, v: CARD_VERSION - 1 }), row("c", null)] },
      { data: [{ id: "b", data: weak }, { id: "c", data: strong }] },
      {},
      {},
    );
    const { items, hasMore } = await listResumes(parseDashboardQuery({}));
    expect(hasMore).toBe(false);
    expect(items.map((i) => i.card?.v)).toEqual([CARD_VERSION, CARD_VERSION, CARD_VERSION]);
    expect(items[1]!.card).toEqual(buildResumeCard(weak, layoutKey(weak)));

    const [list, read, ...writes] = fake.queries;
    // The list never selects `data`; only the stale rows are read, and only the owner's.
    expect(fake.op(list, "select")![0]).not.toMatch(/\bdata\b/);
    expect(read!.ops).toContainEqual(["in", "id", ["b", "c"]]);
    expect(read!.ops).toContainEqual(["eq", "user_id", "user-1"]);
    expect(writes).toHaveLength(2);
    for (const write of writes) {
      const [payload] = fake.op(write, "update") as [Record<string, unknown>];
      expect(Object.keys(payload).sort()).toEqual(["ats_score", "card", "content_hash"]); // metadata only: never data // metadata only: updated_at stays
      expect((payload.card as { v: number }).v).toBe(CARD_VERSION);
      expect(write.ops).toContainEqual(["eq", "user_id", "user-1"]);
    }
  });

  it("gives the page count only when the stored breaks match the card's layout", async () => {
    fake.respond({
      data: [
        row("one", current, { key: current.layoutKey, breaks: [] }),
        row("two", current, { key: current.layoutKey, breaks: [9] }),
        row("other", current, { key: "1:different", breaks: [9] }),
        row("none", current, null),
      ],
    });
    const { items } = await listResumes(parseDashboardQuery({}));
    expect(items.map((i) => i.pages)).toEqual([1, 2, null, null]);
    expect(fake.queries).toHaveLength(1); // every card current: nothing rebuilt
  });

  it("searches the title with wildcards escaped, filters, sorts and asks for one extra row", async () => {
    fake.respond({ data: Array.from({ length: 13 }, (_, i) => row(`r${i}`, current)) });
    const { items, hasMore } = await listResumes(parseDashboardQuery({ q: "50%_off", sort: "name", filter: "strong" }));
    expect(items).toHaveLength(12);
    expect(hasMore).toBe(true);
    const ops = fake.queries[0]!.ops;
    expect(ops).toContainEqual(["ilike", "title", "%50\\%\\_off%"]);
    expect(ops).toContainEqual(["gte", "ats_score", 80]);
    expect(ops).toContainEqual(["order", "title", { ascending: true }]);
    expect(ops).toContainEqual(["limit", 13]);
    expect(ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("filters base resumes or tailored copies by job_id", async () => {
    fake.respond({ data: [] }, { data: [] });
    await listResumes(parseDashboardQuery({ kind: "base" }));
    await listResumes(parseDashboardQuery({ kind: "tailored" }));
    expect(fake.queries[0]!.ops).toContainEqual(["is", "job_id", null]);
    expect(fake.queries[1]!.ops).toContainEqual(["not", "job_id", "is", null]);
  });

  it("gives a tailored copy its job, base (second query, by id) and match, and says when the base changed since", async () => {
    const tailoring = { v: 1, scoreVersion: 1, matchBefore: 48, matchAfter: 66, baseHash: "h1", tailoredAt: "2026-12-10T10:00:00.000Z" };
    const job = { id: "j1", title: "Frontend Developer", company: "Example Tech" };
    fake.respond(
      {
        data: [
          { ...row("copy", current), tailoring, base_resume_id: "b1", job },
          { ...row("same", current), tailoring, base_resume_id: "b2", job: { ...job, company: null } },
          { ...row("orphan", current), tailoring: null, base_resume_id: null, job: { id: "j2", title: "Analyst", company: null } },
          { ...row("base", current), tailoring: null, base_resume_id: null, job: null },
        ],
      },
      {
        data: [
          { id: "b1", title: "Base", content_hash: "h2" },
          { id: "b2", title: "Base 2", content_hash: "h1" },
        ],
      },
    );
    const { items } = await listResumes(parseDashboardQuery({}));
    expect(items[0]!.tailored).toEqual({ job, base: { id: "b1", title: "Base" }, matchBefore: 48, matchAfter: 66, baseUpdated: true });
    expect(items[1]!.tailored).toMatchObject({ base: { id: "b2", title: "Base 2" }, baseUpdated: false });
    expect(items[2]!.tailored).toMatchObject({ base: null, matchAfter: null, baseUpdated: false });
    expect(items[3]!.tailored).toBeNull();

    const [list, bases] = fake.queries;
    expect(fake.op(list!, "select")![0]).toBe(RESUME_LIST_SELECT);
    expect(fake.op(list!, "select")![0]).not.toMatch(/\bdata\b|resumes!/); // never data, never a resumes → resumes embed
    expect(bases!.ops).toContainEqual(["in", "id", ["b1", "b2"]]);
    expect(bases!.ops).toContainEqual(["eq", "user_id", "user-1"]);
  });

  it("a page without tailored copies makes no second query, and a failed base read keeps the dashboard", async () => {
    fake.respond({ data: [{ ...row("a", current), tailoring: null, base_resume_id: null, job: null }] });
    await listResumes(parseDashboardQuery({}));
    expect(fake.queries).toHaveLength(1);

    fake.reset();
    fake.respond(
      { data: [{ ...row("copy", current), tailoring: null, base_resume_id: "b1", job: { id: "j1", title: "Dev", company: null } }] },
      { error: { code: "PGRST000", message: "boom" } },
    );
    const { items } = await listResumes(parseDashboardQuery({}));
    expect(items[0]!.tailored).toMatchObject({ job: { id: "j1" }, base: null });
  });

  it("puts PostgREST's message (not only the code) in the error", async () => {
    fake.respond({ error: { code: "PGRST200", message: "Could not find a relationship between 'resumes' and 'resumes' in the schema cache" } });
    await expect(listResumes(parseDashboardQuery({}))).rejects.toThrow(
      "Could not load resumes: PGRST200: Could not find a relationship between 'resumes' and 'resumes' in the schema cache",
    );
  });
});

describe("getDashboardStats", () => {
  it("adds up every resume from small card fields", async () => {
    fake.respond({
      data: [
        { id: "a", title: "A", updated_at: "x", ats_score: 90, analyzed_at: null, base_resume_id: "b", strength: 86, placeholders: 0, v: 1 },
        { id: "b", title: "B", updated_at: "x", ats_score: 50, analyzed_at: "2026-12-01", base_resume_id: null, strength: 82, placeholders: 2, v: 1 },
        { id: "c", title: "C", updated_at: "x", ats_score: null, analyzed_at: null, base_resume_id: null, strength: null, placeholders: null, v: null },
      ],
    });
    const stats = await getDashboardStats();
    expect(stats).toMatchObject({
      total: 3,
      latest: { id: "a", title: "A" },
      best: { id: "a", strength: 86 },
      // Bands and the best score come from the ATS score (the one the dashboard shows).
      bestAts: { id: "a", score: 90 },
      bands: { strong: 1, good: 0, needs_work: 1 },
      averageAts: 70,
      lowestAts: { id: "b", score: 50 },
      placeholders: 2,
      analyzed: true,
      // "a" is a tailored copy: the strongest BASE resume is the one to tailor.
      tailored: 1,
      tailorTarget: { id: "b" },
    });
    expect(fake.op(fake.queries[0], "select")![0]).not.toMatch(/\bthumb\b|\bdata\b/);
  });

  it("falls back to the latest base resume when no card has a strength yet", async () => {
    fake.respond({
      data: [
        { id: "copy", title: "C", updated_at: "x", ats_score: null, analyzed_at: null, base_resume_id: "old", strength: null, placeholders: null, v: null },
        { id: "new", title: "N", updated_at: "x", ats_score: null, analyzed_at: null, base_resume_id: null, strength: null, placeholders: null, v: null },
        { id: "old", title: "O", updated_at: "x", ats_score: null, analyzed_at: null, base_resume_id: null, strength: null, placeholders: null, v: null },
      ],
    });
    expect(await getDashboardStats()).toMatchObject({ tailored: 1, tailorTarget: { id: "new" } });
  });
});
