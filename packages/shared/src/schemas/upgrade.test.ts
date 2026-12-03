import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { RESUME_SCHEMA_VERSION, ResumeSchema } from "./resume";
import { parseStoredResume, upgradeResume } from "./upgrade";

/** What a resume saved before Step 2.3 looks like: v1, no ids on links or languages. */
const v1 = () => ({
  schemaVersion: 1,
  personal: {
    fullName: "Priya Sharma",
    email: "priya@example.com",
    links: [
      { label: "GitHub", url: "https://github.com/priya" },
      { label: "LinkedIn", url: "https://linkedin.com/in/priya" },
    ],
  },
  projects: [
    { id: "p-1", name: "PlacementTracker", links: [{ label: "Live demo", url: "https://demo.example" }], bullets: [], techStack: [] },
  ],
  languages: [{ name: "English" }, { name: "Hindi", proficiency: "native" }],
});

describe("upgradeResume (v1 -> v2)", () => {
  it("adds deterministic ids to links and languages, and bumps the version", () => {
    const up = upgradeResume(v1()) as ReturnType<typeof v1> & { schemaVersion: number };
    expect(up.schemaVersion).toBe(2);
    expect(up.personal.links.map((l) => (l as { id?: string }).id)).toEqual(["link-0", "link-1"]);
    expect(up.projects[0]!.links.map((l) => (l as { id?: string }).id)).toEqual(["p-1-link-0"]);
    expect(up.languages.map((l) => (l as { id?: string }).id)).toEqual(["lang-0", "lang-1"]);
    // Same input, same ids: stored analyses keep pointing at the right items.
    expect(upgradeResume(v1())).toEqual(up);
  });

  it("never changes content, and the result validates", () => {
    const parsed = parseStoredResume(v1());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.schemaVersion).toBe(RESUME_SCHEMA_VERSION);
    expect(parsed.data.personal.links.map((l) => l.url)).toEqual(["https://github.com/priya", "https://linkedin.com/in/priya"]);
    expect(parsed.data.languages.map((l) => l.name)).toEqual(["English", "Hindi"]);
  });

  it("is idempotent and keeps ids that already exist", () => {
    const once = upgradeResume(v1());
    expect(upgradeResume(once)).toEqual(once);
    const mixed = v1();
    (mixed.languages[0] as { id?: string }).id = "lang-0";
    const up = upgradeResume(mixed) as { languages: Array<{ id: string }> };
    expect(new Set(up.languages.map((l) => l.id)).size).toBe(2);
  });

  it("leaves current documents untouched", () => {
    const current = ResumeSchema.parse(sampleResume);
    expect(upgradeResume(current)).toBe(current);
    expect(parseStoredResume(current).success).toBe(true);
  });

  it("doesn't guess for unknown versions or non-objects: validation fails clearly", () => {
    expect(parseStoredResume({ ...v1(), schemaVersion: 99 }).success).toBe(false);
    expect(parseStoredResume(null).success).toBe(false);
    expect(parseStoredResume("resume").success).toBe(false);
  });

  it("v1 documents fail ResumeSchema directly (so every read must use parseStoredResume)", () => {
    expect(ResumeSchema.safeParse(v1()).success).toBe(false);
  });
});
