import { ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { expect, it, vi } from "vitest";
import { createSectionRegistry } from "./section-registry";
import { withSectionTitle } from "./section-title";
import { entryIndex, inlineError, inlineField, inlineValue, type InlineBridge } from "./inline-text";

function setup() {
  const doc = ResumeSchema.parse(sampleResume);
  const registry = createSectionRegistry();
  const bridge: InlineBridge = { registry, userInput: vi.fn(), undo: vi.fn(), redo: vi.fn(), title: vi.fn() };
  for (const section of ["experience", "projects", "education"] as const) {
    registry.register(section, {
      raw: () => doc[section], read: () => ({valid:true, value:doc[section]}),
      writeEntry: () => true, reveal: vi.fn(), reset: vi.fn(),
    });
  }
  return { doc, resolve: (key: string) => inlineField(key,doc,bridge) };
}

it("edits stored heading case and applies the shared title rules", () => {
  const {doc, resolve} = setup();
  doc.meta.style = { layout: {sectionTitles:{experience:"My work"}} };
  const heading = resolve("experience::heading")!;
  expect(inlineValue(heading,doc)).toBe("My work");
  for (const text of ["", "123", "[X]", "a\nb", "a".repeat(41)]) expect(inlineError(heading,text)).toBeTruthy();
  for (const text of ["É", "a".repeat(40)]) expect(inlineError(heading,text)).toBe("");
});

it("resolves only individual text leaves, with their schema limits", () => {
  const {doc, resolve} = setup();
  const fields = {
    experience:{role:100,organization:150,location:100},
    projects:{name:100,organization:150,role:100,description:500},
    education:{institution:150,degree:100,fieldOfStudy:100},
  };
  for (const section of Object.keys(fields) as (keyof typeof fields)[]) {
    const row = doc[section][0]!;
    for (const [field,max] of Object.entries(fields[section])) {
      Object.assign(row,{[field]:"Example"});
      const target = resolve([section,row.id,field].join(":"))!;
      expect(inlineValue(target,doc)).toBe("Example");
      expect(inlineError(target,"x".repeat(max))).toBe("");
      expect(inlineError(target,"x".repeat(max+1))).toBeTruthy();
    }
    const list = section === "education" ? "highlights" : "bullets";
    Object.assign(row,{[list]:["First","Second"]});
    const line = resolve([section,row.id,list,1].join(":"))!;
    expect(line).toMatchObject({itemId:row.id,index:1,snapshot:["First","Second"]});
    expect(inlineValue(line,doc)).toBe("Second");
    for (const name of ["dates","score","links:0","bullets:99","id"]) expect(resolve([section,row.id,name].join(":"))).toBeUndefined();
  }
  const row = doc.education[0]!;
  row.degree = "B.Sc. (Physics and Electronics)";
  delete row.fieldOfStudy;
  expect(resolve("education:"+row.id+":degree")).toBeUndefined();
});

it("Edit on the page can't set an experience entry's type, or add an entry", () => {
  const {doc, resolve} = setup();
  const row = doc.experience[0]!;
  // Only role, organization, location and bullets of an existing entry are editable on the page.
  expect(resolve(["experience",row.id,"type"].join(":"))).toBeUndefined();
  expect(resolve(["experience","new-entry","role"].join(":"))).toBeUndefined();
});

it("refuses stale or deleted identities and resolves the moved row afresh", () => {
  const {doc, resolve} = setup();
  const row = doc.experience[0]!;
  doc.experience = [row,{...row,id:"another"}];
  const key = "experience:"+row.id+":role";
  const target = resolve(key);
  if (!target || typeof target === "string" || !("itemId" in target)) throw Error("Expected role");
  expect(entryIndex(doc.experience,target)).toBe(0);
  doc.experience.reverse();
  expect(entryIndex(doc.experience,target)).toBe(-1);
  expect(resolve(key)).toMatchObject({itemId:row.id,order:JSON.stringify(["another",row.id])});
  doc.experience.pop();
  expect(entryIndex(doc.experience,target)).toBe(-1);
  expect(resolve(key)).toBeUndefined();
});

it("reset restores only the chosen template title", () => {
  const titles = { experience: "Work", projects: "Selected projects" };
  expect(withSectionTitle(titles, "experience")).toEqual({projects:"Selected projects"});
  expect(withSectionTitle({experience:"Work"}, "experience")).toBeUndefined();
  expect(titles.experience).toBe("Work");
});
