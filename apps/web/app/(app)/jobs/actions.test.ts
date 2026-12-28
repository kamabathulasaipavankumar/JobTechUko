import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = new Headers({ origin: "https://example.org", host: "example.org" });
vi.mock("next/headers", () => ({ headers: () => h }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: () => ({ id: "owner" }) }));
const consent = vi.fn();
vi.mock("@/lib/consent", () => ({ actionConsent: (id: string) => consent(id) }));
const query = {
  select: vi.fn().mockReturnThis(), insert: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(),
  delete: vi.fn().mockReturnThis(), match: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  single: vi.fn(), maybeSingle: vi.fn(),
};
const client = vi.fn(() => ({ from: () => query }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => client() }));
const { createJob, updateJob, changeJobStatus, deleteJob, linkJob, markApplied, prepareJob } = await import("./actions");
const id = "0d81d69b-dfdd-41de-a6a8-ae405f1af144";
const key = { id, revision: 2 };
const form = { company: "Example", role: "Developer" };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("JOBS_ENABLED", "true");
  consent.mockResolvedValue(null);
});
afterEach(() => { vi.unstubAllEnvs(); h.set("origin", "https://example.org"); });

it("refuses disabled and cross-origin requests before database access", async () => {
  vi.stubEnv("JOBS_ENABLED", "false");
  expect((await createJob(id, form)).ok).toBe(false);
  vi.stubEnv("JOBS_ENABLED", "true");
  h.set("origin", "https://other.org");
  expect((await deleteJob(key)).ok).toBe(false);
  expect(client).not.toHaveBeenCalled();
});
it("refuses all writes without consent", async () => {
  consent.mockResolvedValue({ ok: false, reason: "consent_required" });
  for (const result of await Promise.all([createJob(id, form), updateJob(key, form), changeJobStatus(key, "offer"), deleteJob(key), linkJob(key, id), markApplied(id, null, "", {}), prepareJob(key, "a".repeat(400))]))
    expect(result).toMatchObject({ ok: false, reason: "consent_required" });
  expect(consent).toHaveBeenCalledWith("owner");
  expect(client).not.toHaveBeenCalled();
});
it.each([{ code: "23505" }, { code: "23514", message: "Tracker limit reached" }])("returns the owner's row on retry %#", async error => {
  query.single.mockResolvedValueOnce({ error });
  query.maybeSingle.mockResolvedValueOnce({ data: key });
  expect(await createJob(id, form)).toEqual({ ok: true, row: key });
  expect(query.eq).toHaveBeenCalledWith("user_id", "owner");
  expect(query.eq).toHaveBeenCalledWith("id", id);
});
it("explains the 500 cap when the ID is new", async () => {
  query.single.mockResolvedValueOnce({ error: { code: "23514", message: "Tracker limit reached" } });
  query.maybeSingle.mockResolvedValueOnce({ data: null });
  expect(await createJob(id, form)).toMatchObject({ ok: false, error: expect.stringContaining("500") });
});
it("cannot delete an invisible other-owner ID", async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: null });
  expect(await deleteJob(key)).toMatchObject({ ok: false, reload: true });
  expect(query.match).toHaveBeenCalledWith({ ...key, user_id: "owner" });
  expect(query.delete).not.toHaveBeenCalled();
});
it("checks the revision again on write and preserves the date across stages", async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: { status: "applied", applied_on: "2026-10-10" } }).mockResolvedValueOnce({ data: null });
  expect(await changeJobStatus(key, "interview")).toMatchObject({ ok: false, reload: true });
  expect(query.match).toHaveBeenNthCalledWith(2, { ...key, user_id: "owner" });
  expect(query.update).toHaveBeenCalledWith({ status: "interview", applied_on: "2026-10-10" });
});
it("requires confirmation to clear a previous application date", async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: { applied_on: "2026-10-10" } });
  expect((await updateJob(key, form)).ok).toBe(false);
  expect(query.update).not.toHaveBeenCalled();
});

it("requires confirmation and the same revision to replace a link", async () => {
  const old = { revision: 2, copy_id: "previous" };
  query.maybeSingle.mockResolvedValueOnce({ data: old }).mockResolvedValueOnce({ data: old })
    .mockResolvedValueOnce({ data: { id } });
  expect((await linkJob(key, id)).ok).toBe(false);
  expect(query.update).not.toHaveBeenCalled();
  expect((await linkJob(key, id, true)).ok).toBe(true);
  expect(query.update).toHaveBeenCalledWith({ copy_id: id });
  expect(query.match).toHaveBeenLastCalledWith({ ...key, user_id: "owner" });
});

it("an already-linked retry succeeds without another write", async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: { revision: 3, copy_id: id } });
  expect((await linkJob(key, id)).ok).toBe(true);
  expect(query.update).not.toHaveBeenCalled();
});

it.each(["interview", "offer", "saved"])("records a date without downgrading %s", async status => {
  query.maybeSingle.mockResolvedValueOnce({ data: { ...key, status } }).mockResolvedValueOnce({ data: { id } });
  expect((await markApplied(id, key, "2026-12-03", {})).ok).toBe(true);
  expect(query.update).toHaveBeenCalledWith({ applied_on: "2026-12-03", status: status === "saved" ? "applied" : status });
});
