import {
  CertificationSchema,
  EducationSchema,
  ExperienceSchema,
  LanguageSchema,
  PersonalInfoSchema,
  ProjectSchema,
  ResumeSchema,
  SkillGroupSchema,
  createEmptyResume,
} from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { friendlyZodError } from "@/components/forms/zod-errors";
import { cleanItems, cleanObject } from "./clean";
import { emptyToUndefined, normalizePhone, normalizeUrl } from "./normalize";

type Raw = Record<string, unknown>;
const parseList = (schema: z.ZodType, items: Raw[]) =>
  z.array(schema).safeParse(cleanItems(items), { error: friendlyZodError });
const messages = (r: { error?: z.ZodError }) => (r.error?.issues ?? []).map((i) => `${i.path.join(".")}: ${i.message}`);

describe("normalizePhone", () => {
  it.each([
    ["98765 43210", "+919876543210"],
    ["098765-43210", "+919876543210"],
    ["91 98765 43210", "+919876543210"],
    ["+91 98765 43210", "+919876543210"],
    ["(0044) 20 7946 0958", "+442079460958"],
    ["", ""],
    ["12345", "12345"],
  ])("%j → %j", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it("normalized Indian numbers pass the schema", () => {
    expect(PersonalInfoSchema.shape.phone.safeParse(normalizePhone("98765 43210")).success).toBe(true);
  });
});

describe("normalizeUrl / emptyToUndefined", () => {
  it.each([
    ["linkedin.com/in/me", "https://linkedin.com/in/me"],
    ["  github.com/x ", "https://github.com/x"],
    ["https://a.dev", "https://a.dev"],
    ["http://a.dev", "http://a.dev"],
    ["", ""],
  ])("%j → %j", (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected);
  });
  it("blank strings become undefined", () => {
    expect(emptyToUndefined("  ")).toBeUndefined();
    expect(emptyToUndefined("x")).toBe("x");
  });
});

describe("cleanItems", () => {
  const eduRaw: Raw[] = [
    {
      id: "e1",
      level: "undergraduate",
      institution: "PSG College of Technology",
      degree: "B.Tech",
      fieldOfStudy: "",
      dates: { start: "2022-08", end: "", current: true },
      score: { type: "cgpa", value: "8.6", outOf: "" },
      highlights: ["Ranked 3rd", "", "  "],
    },
    { id: "e2", level: "class_12", institution: "KV", boardOrUniversity: "CBSE", dates: { end: "2022" }, score: { type: "percentage", value: "92.4" } },
    { id: "e3", level: "class_10", institution: "KV", dates: { start: "", end: "", current: false }, score: { value: "" }, highlights: [""] },
  ];
  const [a, b, c] = cleanItems(eduRaw) as Raw[] & { dates?: Raw; score?: Raw }[];

  it("raw form values validate after cleaning", () => {
    expect(parseList(EducationSchema, eduRaw).success).toBe(true);
  });
  it("drops blanks, converts numbers, removes empty objects", () => {
    expect(a!.highlights).toEqual(["Ranked 3rd"]);
    expect("fieldOfStudy" in a!).toBe(false);
    expect(a!.dates).toEqual({ start: "2022-08", end: undefined, current: true });
    expect(a!.score).toEqual({ type: "cgpa", value: 8.6, outOf: 10 });
    expect((b!.dates as Raw).end).toBe("2022");
    expect("dates" in c! || "score" in c!).toBe(false);
  });
  it("drops untouched link rows", () => {
    const r = parseList(ProjectSchema, [
      { id: "p1", name: "X", links: [{ id: "l1", label: "", url: "" }, { id: "l2", label: "GitHub", url: "https://github.com/a" }] },
    ]);
    expect(r.success && (r.data as { links: unknown[] }[])[0]!.links).toHaveLength(1);
  });
  it("basics: blank optional fields are fine", () => {
    expect(PersonalInfoSchema.safeParse(cleanObject({ fullName: "A", email: "a@b.com", phone: "", links: [{ id: "l1", label: "", url: "" }] })).success).toBe(true);
  });
});

describe("friendlyZodError", () => {
  it.each([
    [EducationSchema, { id: "e", level: "undergraduate", institution: "", highlights: [] }, "0.institution: This field is required"],
    [EducationSchema, { id: "e", level: "undergraduate", institution: "X", score: { type: "cgpa", value: "eight" } }, "0.score.value: Enter a number"],
    [EducationSchema, { id: "e", level: "class_12", institution: "X", score: { type: "percentage", value: "120" } }, "0.score.value: Must be 100 or less"],
    [ExperienceSchema, { id: "x", type: "internship", role: "R", organization: "O", bullets: Array(9).fill("b") }, "0.bullets: You can add up to 8"],
    [ProjectSchema, { id: "p", name: "X", links: [{ id: "l1", label: "Demo", url: "not a url" }] }, "0.links.0.url: Enter a full link, e.g. https://example.com"],
    [SkillGroupSchema, { id: "s", category: "Languages", skills: [""] }, "0.skills: Add at least 1"],
  ])("friendly message %#", (schema, item, expected) => {
    expect(messages(parseList(schema, [item]))).toContain(expected);
  });

  it("schema-defined messages still win (date format)", () => {
    const r = parseList(EducationSchema, [{ id: "e", level: "undergraduate", institution: "X", dates: { start: "Aug 2022" } }]);
    expect(messages(r).join()).toContain("Use YYYY, YYYY-MM or YYYY-MM-DD");
  });

  it("every section's cleaned data merges into a valid resume", () => {
    const doc = {
      ...createEmptyResume({ fullName: "Ananya", email: "a@b.com" }),
      summary: "Final-year student.",
      skills: parseList(SkillGroupSchema, [{ id: "s1", category: "Languages", skills: ["Java"] }]).data,
      certifications: parseList(CertificationSchema, [{ id: "c1", name: "Java", issuer: "", credentialUrl: "" }]).data,
      languages: parseList(LanguageSchema, [{ id: "lang-1", name: "Tamil" }]).data,
    };
    expect(ResumeSchema.safeParse(doc).success).toBe(true);
  });
});

describe("workspace views (?view=)", () => {
  it("accepts every mode and the phone-only preview tab; anything else is Edit", async () => {
    const { modeOfView, parseEditorView } = await import("./sections");
    for (const v of ["analysis", "tailoring", "edit", "preview", "design"]) expect(parseEditorView(v)).toBe(v);
    expect(parseEditorView("chat")).toBe("edit"); // Chat left the workspace: old links open Edit
    expect(modeOfView("design")).toBe("edit");
    expect(parseEditorView("settings")).toBe("edit");
    expect(parseEditorView(undefined)).toBe("edit");
    expect(modeOfView("preview")).toBe("edit");
  });
});
