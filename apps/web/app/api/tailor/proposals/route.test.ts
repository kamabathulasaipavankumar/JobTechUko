import { ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { expect, it, vi } from "vitest";

const runTailoringProposals = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getApiUser: async () => ({ id: "user" }),
}));
vi.mock("@/lib/ai/analysis-run", () => ({
  loadResumeForAnalysis: async () => ({ ok: true, resume: ResumeSchema.parse(sampleResume) }),
}));
vi.mock("@/lib/tailoring/run", () => ({
  loadJob: async () => ({
    ok: true,
    extraction: {
      mustHave: ["React", "Founding Engineer", "mentor junior engineers"],
      keywords: ["connected vehicles"], niceToHave: ["software development experience"], responsibilities: [],
    },
  }),
  runTailoringProposals,
}));
const { POST } = await import("./route");

it.each(["Founding Engineer", "mentor junior engineers", "connected vehicles", "software development experience", "Docker"])(
  "rejects %s before reserving tailoring quota", async (term) => {
    const response = await POST(new Request("https://example.org/api/tailor/proposals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resumeId: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f",
        jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c",
        userSkills: [{ id: "u1", term, level: "working", entry: null }],
      }),
    }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: "Only skills listed for this job can be added." });
    expect(runTailoringProposals).not.toHaveBeenCalled();
  },
);
