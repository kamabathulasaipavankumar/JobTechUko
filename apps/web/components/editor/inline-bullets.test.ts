import { ExperienceSchema, EducationSchema, ProjectSchema } from "@jobtechuko/shared";
import { expect, it } from "vitest";
import { bulletAt, bulletError, editLines, emptyBullet } from "./inline-bullets";
import type { EntryField } from "./inline-text";

const entry: EntryField = {
  section:"experience", itemId:"saved-id", order:'["saved-id"]', field:"role",
  key:"experience:saved-id:role", label:"role", max:100, required:true,
};

it.each([["experience",8],["projects",6],["education",5]] as const)("enforces %s caps and keeps drafts out of the form", (section,cap) => {
  const parent = {...entry,section};
  const schema = {
    experience: ExperienceSchema.shape.bullets,
    education: EducationSchema.shape.highlights,
    projects: ProjectSchema.shape.bullets,
  }[section];
  expect(schema.safeParse(Array(cap).fill("x".repeat(300))).success).toBe(true);
  expect(schema.safeParse(Array(cap + 1).fill("x")).success).toBe(false);
  expect(schema.safeParse(["x".repeat(301)]).success).toBe(false);
  const list = Array.from({length:cap-1}, (_,i) => "Line " + i);
  const draft = bulletAt(parent,list,1,true);
  expect(draft.field).toBe(section === "education" ? "highlights" : "bullets");
  expect(editLines(draft,list,"  ")).toBeUndefined();
  expect(editLines(draft,list,null)).toBeUndefined();
  expect(list).toHaveLength(cap-1);
  const full = editLines(draft,list,"a".repeat(300))!;
  expect(full).toHaveLength(cap);
  expect(full[1]).toBe("a".repeat(300));
  expect(editLines(bulletAt(parent,full,0,true),full,"Overflow")).toBeUndefined();
  const target = bulletAt(parent,full,1);
  expect(bulletError(target," ")).toBe(emptyBullet);
  for (const text of ["", "a\nb","a\rb","x".repeat(301)]) expect(editLines(target,full,text)).toBeUndefined();
  expect(editLines(target,full,null)).toEqual(list);
});

it("checks the entire raw snapshot including empty controls and duplicate text", () => {
  const lines = ["First", "", "Same", "Same"];
  const target = bulletAt(entry,lines,2);
  expect(editLines(target,lines,"Changed")).toEqual(["First","","Same","Changed"]);
  for (const stale of [["New","","Same","Same"], [...lines].reverse(),lines.slice(1),[...lines,"New"]]) {
    expect(editLines(target,stale,"Oops")).toBeUndefined();
    expect(editLines(target,stale,null)).toBeUndefined();
  }
  expect(editLines(bulletAt(entry,lines,3),lines,"Oops")).toBeUndefined();
});
