import { JD_MIN_CHARS, ResumeSchema, TailorMatchRequestSchema, createEmptyResume, sampleResume, type Resume } from "@jobtechuko/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const getApiUser = vi.fn(async (): Promise<{ id: string; email: string } | null> => ({ id: "user-1", email: "a@example.com" }));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getApiUser: () => getApiUser(),
}));
const loadResume = vi.fn(async (): Promise<{ ok: true; id: string; resume: Resume }> => ({ ok: true, id: ID, resume: ResumeSchema.parse(sampleResume) }));
vi.mock("@/lib/ai/analysis-run", () => ({ loadResumeForAnalysis: () => loadResume() }));

const { readTailorRequest } = await import("./request");

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const JD = "Responsibilities: build REST APIs in Node.js. ".repeat(10);

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3100/api/tailor/match", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3100", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const refusal = async (r: Awaited<ReturnType<typeof readTailorRequest>>) => {
  if (r.ok) throw new Error("expected a refusal");
  return { status: r.response.status, body: (await r.response.json()) as { error: string; code?: string } };
};

beforeEach(() => {
  getApiUser.mockClear();
  loadResume.mockClear();
});

describe("readTailorRequest: refused before any AI call", () => {
  it("accepts a JD for the user's own resume that has something to tailor", async () => {
    const r = await readTailorRequest(post({ resumeId: ID, description: JD, title: " Backend Engineer ", company: "" }), TailorMatchRequestSchema);
    if (!r.ok) throw new Error("expected ok");
    expect(r.body).toMatchObject({ description: JD.trim(), title: "Backend Engineer", company: undefined });
  });

  it("cross-site posts are refused (403) before the session is read", async () => {
    const { status } = await refusal(await readTailorRequest(post({}, { origin: "https://evil.example", "sec-fetch-site": "cross-site" }), TailorMatchRequestSchema));
    expect(status).toBe(403);
    expect(getApiUser).not.toHaveBeenCalled();
  });

  it("signed out: 401 JSON, never a redirect", async () => {
    getApiUser.mockResolvedValueOnce(null);
    expect((await refusal(await readTailorRequest(post({ resumeId: ID, description: JD }), TailorMatchRequestSchema))).status).toBe(401);
  });

  it(`a JD under ${JD_MIN_CHARS} characters gets the field's own message (no AI call, nothing counted)`, async () => {
    const { status, body } = await refusal(await readTailorRequest(post({ resumeId: ID, description: "React developer, Bengaluru" }), TailorMatchRequestSchema));
    expect(status).toBe(422);
    expect(body.error).toMatch(/too short to be a job description/);
    expect(loadResume).not.toHaveBeenCalled();
  });

  it("a nearly empty resume: nothing to tailor (422), before any AI call", async () => {
    loadResume.mockResolvedValueOnce({ ok: true, id: ID, resume: createEmptyResume({ fullName: "Asha Rao", email: "asha@example.com" }) });
    const { status, body } = await refusal(await readTailorRequest(post({ resumeId: ID, description: JD }), TailorMatchRequestSchema));
    expect(status).toBe(422);
    expect(body).toMatchObject({ code: "nothing_to_tailor" });
    expect(body.error).toMatch(/nothing to tailor/);
  });

  it("a body that isn't JSON, or is far too big, is refused", async () => {
    expect((await refusal(await readTailorRequest(post("{not json"), TailorMatchRequestSchema))).status).toBe(400);
    expect((await refusal(await readTailorRequest(post({}, { "content-length": String(200 * 1024) }), TailorMatchRequestSchema))).status).toBe(413);
  });
});
