import { ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { expect, it } from "vitest";
import { fieldLabel, parseField, resolveField } from "./find-field";

const resume = ResumeSchema.parse(sampleResume);
const row = resume.experience[0]!;
const bullet = parseField("experience:exp-1:bullets:1")!;

it("uses the persisted ID across reorders and skips unsaved blank inputs", () => {
  const rows = [{ ...row, id: "another" }, { ...row, bullets: ["", ...row.bullets] }];
  expect(resolveField(bullet, resume, rows)).toEqual({ ...bullet, index: 2 });
  expect(resolveField(parseField("experience::heading")!, resume, rows)).toEqual({section:"experience", itemId:row.id});
  expect(fieldLabel("experience:exp-1:role", resume)).toBe("Find job title, Experience 1 in the form");
});

it("finds the same link by its ID and handles encoded item IDs", () => {
  const target = parseField("personal::links:0")!;
  expect(resolveField(target, resume, { links: [...resume.personal.links].reverse() })?.index).toBe(1);
  expect(parseField("experience:a%3Ab:role")?.itemId).toBe("a:b");
});

it("rejects missing, stale or moved bullet targets and unknown fields", () => {
  for (const rows of [undefined, [], [{...row, bullets: []}], [{...row, bullets: [...row.bullets].reverse()}]]) {
    expect(resolveField(bullet, resume, rows)).toBeNull();
  }
  for (const key of ["personal::id", "experience::role", "experience:exp-1:bullets:-1", "projects:x:type", "constructor::heading", "personal::links", "personal::email:0"]) {
    expect(parseField(key)).toBeNull();
  }
});
