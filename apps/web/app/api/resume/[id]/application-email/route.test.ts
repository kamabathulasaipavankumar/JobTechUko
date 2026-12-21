import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
let user: { id: string } | null = { id: "user-1" };
const loadCopyForEmail = vi.fn();
const draftApplicationEmail = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getApiUser: async () => user,
}));
vi.mock("@/lib/application-email/run", () => ({
  loadCopyForEmail: (...args: unknown[]) => loadCopyForEmail(...args),
  draftApplicationEmail: (...args: unknown[]) => draftApplicationEmail(...args),
}));
const { POST } = await import("./route");

const ctx = { params: Promise.resolve({ id: ID }) };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request(`https://example.org/api/resume/${ID}/application-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    ctx as never,
  );
const loaded = { ok: true, id: ID, resume: {}, job: { id: "job-1" } };
const draft = { v: 1, source: "ai" };

beforeEach(() => {
  user = { id: "user-1" };
  loadCopyForEmail.mockReset().mockResolvedValue(loaded);
  draftApplicationEmail.mockReset().mockResolvedValue({ ok: true, draft });
});

describe("POST /api/resume/:id/application-email", () => {
  it("drafts for the user's own copy with the request's signal, and answers the stored draft (no-store)", async () => {
    const response = await post({ mode: "ai", to: "hr@example.org" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ ok: true, draft });
    expect(loadCopyForEmail).toHaveBeenCalledWith("user-1", ID);
    const args = draftApplicationEmail.mock.calls[0]![0] as { userId: string; request: unknown; signal: unknown };
    expect(args).toMatchObject({ userId: "user-1", id: ID, request: { mode: "ai", to: "hr@example.org", includePhone: true } });
    expect(args.signal).toBeInstanceOf(AbortSignal);
  });

  it("tells the client when AI wasn't used: a fallback draft comes back with its source and reason", async () => {
    const fallback = { v: 1, source: "template", templateReason: "quota" };
    draftApplicationEmail.mockResolvedValue({ ok: true, draft: fallback });
    const response = await post({ mode: "ai" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, draft: fallback });
  });

  it("answers 409 when a draft for this copy is already being made", async () => {
    draftApplicationEmail.mockResolvedValue({ ok: false, status: 409, error: "An email for this resume is already being drafted.", code: "in_progress" });
    const response = await post({ mode: "ai" });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ ok: false, code: "in_progress" });
  });

  it("passes on why the copy can't be drafted for (not a copy, job deleted, not found)", async () => {
    loadCopyForEmail.mockResolvedValue({ ok: false, status: 422, error: "deleted", code: "job_deleted" });
    const response = await post({ mode: "template" });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ ok: false, error: "deleted", code: "job_deleted" });
    expect(draftApplicationEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["a cross-site post", () => post({ mode: "ai" }, { "Sec-Fetch-Site": "cross-site" }), 403],
    ["no session", () => ((user = null), post({ mode: "ai" })), 401],
    ["unreadable JSON", () => post("{"), 400],
    ["an unknown mode", () => post({ mode: "send" }), 422],
    ["a bad recipient", () => post({ mode: "ai", to: "a@b.example\nBcc: c@d.example" }), 422],
    ["an oversized body", () => post({ mode: "ai", to: "", pad: "x".repeat(5000) }), 413],
  ])("refuses %s before loading anything", async (_label, send, status) => {
    const response = await send();
    expect(response.status).toBe(status);
    expect(loadCopyForEmail).not.toHaveBeenCalled();
    expect(draftApplicationEmail).not.toHaveBeenCalled();
  });
});
