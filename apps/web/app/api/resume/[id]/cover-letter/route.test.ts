import { parseAiConfig } from "@jobtechuko/ai";
import { InMemoryLedger } from "@jobtechuko/ai/testing";
import { coverLetterResourceId, JD_WITH_EMAIL, ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { createFakeSupabase, type Result } from "@/test/fake-supabase";

const db = createFakeSupabase();
let ledger: InMemoryLedger;
let signedIn = true;
let enabled = true;
let provider: "ok" | "filtered" | "error" = "ok";
let answered: () => void;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getApiUser: async () => signedIn ? { id: "owner" } : null,
  getCurrentUser: async () => ({ id: "owner" }),
}));
vi.mock("@/lib/env.server", () => ({
  getAiConfig: () => parseAiConfig({ AI_ENABLED: String(enabled), AI_PROVIDER: "fake", AI_GLOBAL_DAILY_CAP: "100" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.client }));
vi.mock("@/lib/ai/ledger", () => ({ get supabaseLedger() { return ledger; } }));
// Keep the actual metering, task schema, filtering and persistence. Remove only fake latency.
vi.mock("@jobtechuko/ai", async importOriginal => {
  const ai = await importOriginal<typeof import("@jobtechuko/ai")>();
  return {
    ...ai,
    applicationEmailTask: { ...ai.applicationEmailTask, fakeDelayMs: 0 },
    coverLetterTask: {
      ...ai.coverLetterTask, fakeDelayMs: 0,
      fake(input: Parameters<typeof ai.coverLetterTask.fake>[0]) {
        if (provider === "error") throw new ai.AiError("provider_unavailable");
        if (provider === "filtered") return { evidence: [], fit: ["I admire this firm."] };
        return ai.coverLetterTask.fake(input);
      },
    },
    filterCoverLetter(...args: Parameters<typeof ai.filterCoverLetter>) {
      answered();
      return ai.filterCoverLetter(...args);
    },
  };
});

const { POST } = await import("./route");
const { draftApplicationEmail } = await import("@/lib/application-email/run");
const id = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const jobId = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";
const resume = ResumeSchema.parse(sampleResume);
const extraction = {
  isJobDescription: true, role: "Backend Developer", company: "Example Systems Pvt Ltd",
  seniority: "fresher" as const, mustHave: ["Node.js", "SQL", "Git"], niceToHave: [],
  responsibilities: [], keywords: [],
};
const createdAt = "2026-12-17T10:00:00.000Z";
const copy = { data: resume, job_id: jobId, base_resume_id: "base", cover_letter: null };
const job = { id: jobId, description: JD_WITH_EMAIL, company: null, extraction };
const storedJob = { data: { ...job, analysis: { v: 1, extraction, promptVersion: 2, createdAt } } };
const prior = { v: 1, jobId, source: "ai", paragraphs: ["A", "B", "C"], createdAt, editedAt: "2026-12-17T11:00:00.000Z" };
const queue = (write: Result = { data: { id } }) => db.respond({ data: copy }, storedJob, write);
const post = (body: unknown = { mode: "ai" }, signal?: AbortSignal, origin = "https://test.example") =>
  POST(new Request("https://test.example/api/resume/" + id + "/cover-letter", {
    method: "POST", headers: { origin }, signal, body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
const writes = () => db.queries.filter(q => db.op(q, "update"));
beforeEach(() => {
  db.reset();
  ledger = new InMemoryLedger();
  signedIn = enabled = true;
  provider = "ok";
  answered = () => {};
});

it("refuses cross-origin, invalid input, supplied resource and signed-out calls before loading", async () => {
  expect((await post({}, undefined, "https://other.example")).status).toBe(403);
  expect((await post("{")).status).toBe(400);
  expect((await post("x".repeat(4097))).status).toBe(413);
  expect((await post({ mode: "ai", resource: id })).status).toBe(422);
  signedIn = false;
  expect((await post()).status).toBe(401);
  expect(db.queries).toHaveLength(0);
});

it("requires an owned tailored copy and a live owned job for either mode", async () => {
  db.respond({ data: null }, { data: { ...copy, job_id: null, base_resume_id: null } },
    { data: { ...copy, job_id: null } }, { data: copy }, { data: null });
  expect((await post()).status).toBe(404);
  expect(await (await post()).json()).toMatchObject({ code: "not_a_copy" });
  expect(await (await post({ mode: "template" })).json()).toMatchObject({ code: "job_deleted" });
  expect((await post()).status).toBe(422);
  for (const q of db.queries) expect(q.ops).toContainEqual(["eq", "user_id", "owner"]);
  expect(ledger.calls).toHaveLength(0);
});

it("saves only the free letter with no AI usage", async () => {
  queue();
  const response = await post({ mode: "template" });
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  const { draft } = await response.json();
  expect(draft).toMatchObject({ source: "template", templateReason: "chosen" });
  expect(db.op(writes()[0], "update")).toEqual([{ cover_letter: draft }]);
  expect(ledger.calls).toHaveLength(0);
});

it.each(["consent_required", "in_progress", "no_profile"] as const)("returns %s without writing or charging", async reason => {
  ledger.refuse = reason;
  queue();
  const response = await post();
  expect(response.status).toBe(reason === "in_progress" ? 409 : reason === "consent_required" ? 403 : 401);
  expect(await response.json()).toMatchObject({ code: reason === "in_progress" ? reason : "quota:" + reason });
  expect(writes()).toHaveLength(0);
  expect(ledger.rows.size).toBe(0);
});

it.each(["ai_off", "quota", "filtered", "error"])("falls back safely for %s", async reason => {
  if (reason === "ai_off") enabled = false;
  if (reason === "quota") ledger.refuse = "quota_exhausted";
  if (reason === "filtered" || reason === "error") provider = reason;
  queue();
  expect(await (await post()).json()).toMatchObject({ draft: { source: "template", templateReason: reason } });
  expect(ledger.count("complete")).toBe(0);
  expect(ledger.count("refund")).toBe(["filtered", "error"].includes(reason) ? 1 : 0);
});

it("refunds a cancellation before the answer and does not write", async () => {
  queue();
  const controller = new AbortController();
  const reserve = ledger.reserve.bind(ledger);
  ledger.reserve = async (...args) => {
    const result = await reserve(...args);
    controller.abort();
    return result;
  };
  expect((await post(undefined, controller.signal)).status).toBe(499);
  expect(ledger.calls.at(-1)).toMatchObject({ op: "refund", errorCode: "cancelled" });
  expect(writes()).toHaveLength(0);
});

it("persists and charges once after an answer even when cancelled", async () => {
  queue();
  const controller = new AbortController();
  answered = () => controller.abort();
  expect(await (await post(undefined, controller.signal)).json()).toMatchObject({ draft: { source: "ai" } });
  expect(controller.signal.aborted).toBe(true);
  expect(ledger.count("complete")).toBe(1);
  expect(writes()[0]!.ops).toContainEqual(["is", "cover_letter", null]);
});

it("refuses stale tabs before charging and refunds lost edits at write time", async () => {
  const existing = { data: { ...copy, cover_letter: prior } };
  db.respond(existing, existing, existing, storedJob, { data: null });
  expect((await post()).status).toBe(409);
  expect((await post({ mode: "ai", previousCreatedAt: createdAt })).status).toBe(409);
  expect(ledger.calls).toHaveLength(0);
  const response = await post({ mode: "ai", previousCreatedAt: createdAt, previousEditedAt: prior.editedAt });
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: "replaced", error: expect.stringContaining("Reload") });
  expect(ledger.calls.at(-1)).toMatchObject({ op: "refund", errorCode: "save_failed" });
  expect(writes()[0]!.ops).toEqual(expect.arrayContaining([
    ["eq", "id", id], ["eq", "user_id", "owner"], ["eq", "job_id", jobId],
    ["eq", "cover_letter->>createdAt", createdAt], ["eq", "cover_letter->>editedAt", prior.editedAt],
  ]));
});

it.each([400, 503])("handles save failure %i without a second write", async status => {
  queue({ status, error: { code: "failed" } });
  expect((await post()).status).toBe(500);
  expect(ledger.count("refund")).toBe(status === 503 ? 1 : 0);
  expect(ledger.count("complete")).toBe(status === 400 ? 1 : 0);
  expect(writes()).toHaveLength(1);
});

it("charges email and letter once each while a second letter is blocked on the same copy", async () => {
  let started!: () => void;
  let resumeFirst!: () => void;
  const pending = new Promise<void>(resolve => { started = resolve; });
  const release = new Promise<void>(resolve => { resumeFirst = resolve; });
  const reserve = ledger.reserve.bind(ledger);
  ledger.reserve = async (...args) => {
    const reservation = await reserve(...args);
    if (reservation.ok && reservation.id === "usage-1") {
      started();
      await release;
    }
    return reservation;
  };
  db.respond({ data: copy }, storedJob);
  const first = post();
  await pending;
  queue();
  expect((await post()).status).toBe(409);
  const email = await draftApplicationEmail({ userId: "owner", id, resume, job, request: { mode: "ai", to: "", includePhone: true } });
  expect(email).toMatchObject({ ok: true, draft: { source: "ai" } });
  db.respond({ data: { id } });
  resumeFirst();
  expect(await (await first).json()).toMatchObject({ draft: { source: "ai" } });
  const resource = await coverLetterResourceId(id);
  expect(resource).not.toBe(id);
  expect(ledger.calls.filter(c => c.op === "reserve").map(c => c.resource)).toEqual([resource, resource, id]);
  expect([...ledger.rows.values()]).toEqual(["succeeded", "succeeded"]);
  expect(ledger.count("complete")).toBe(2);
});

it("refunds the initial generation if a free letter filled the empty slot meanwhile", async () => {
  queue({ data: null });
  const response = await post();
  expect(response.status).toBe(409);
  expect(writes()[0]!.ops).toContainEqual(["is", "cover_letter", null]);
  expect(ledger.calls.at(-1)).toMatchObject({ op: "refund", errorCode: "save_failed" });
  expect(writes()).toHaveLength(1);
});

it("protects an unedited draft when replacing with a template and never reserves AI", async () => {
  db.respond({ data: { ...copy, cover_letter: { ...prior, editedAt: null } } }, storedJob, { data: null });
  const response = await post({ mode: "template", previousCreatedAt: createdAt });
  expect(response.status).toBe(409);
  expect(writes()[0]!.ops).toContainEqual(["is", "cover_letter->>editedAt", null]);
  expect(ledger.calls).toHaveLength(0);
});

it("keeps failed saves private and does not claim a template was saved", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    queue({ error: { code: "08006", message: "sensitive@example.org" } });
    const response = await post({ mode: "template" });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("sensitive");
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
