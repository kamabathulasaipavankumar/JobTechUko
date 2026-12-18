import { describe, expect, it } from "vitest";
import { inflationVerbs, unsupportedInflation } from "./unverified-claims";

describe("leadership verbs: verbs, not nouns spelled the same", () => {
  it.each([
    "Placement-cell portal for tracking drives and student applications.",
    "Organised two blood donation drives on campus.",
    "Coordinated the campus placement drive for 300 students.",
    "Volunteered in tree plantation drives.",
    "Backed up project files to Google Drive.",
    "Recovered data from a failed hard drive.",
    "Scheduled interviews for all drives this semester.",
    "Followed up on 40 qualified leads from the college fest.",
    "Built an LED matrix display with an Arduino.",
    "Programmed RGB LEDs for a smart lamp.",
    "Designed an led strip controller in C.",
    "Holds a valid driving licence.",
  ])("no verb in %j", (text) => {
    expect(inflationVerbs(text)).toEqual([]);
  });

  it.each([
    ["Drives adoption of TypeScript across the team.", "drives"],
    ["Drove the migration to TypeScript.", "drove"],
    ["Drive the roadmap for the club website.", "drive"],
    ["The intern drives weekly releases.", "drives"],
    ["Led the coding club's hackathon team.", "led"],
    ["Leads a team of 4 volunteers.", "leads"],
    ["Migrated 30 modules to TypeScript, driving type safety.", "driving"],
    ["Spearheaded the placement drive website.", "spearheaded"],
  ] as const)("finds the verb in %j", (text, verb) => {
    expect(inflationVerbs(text)).toContain(verb);
  });

  it("a noun in the source no longer allows every leadership verb", () => {
    const source = "placement-cell portal for tracking drives and student applications.";
    expect(unsupportedInflation("Led the backend work for the placement portal.", source)).toEqual(["led"]);
    expect(unsupportedInflation("Led the backend work.", "Built an LED matrix display.")).toEqual(["led"]);
    // A real verb in the source still allows the others, as before.
    expect(unsupportedInflation("Led the backend work.", "Drove the migration to TypeScript.")).toEqual([]);
  });
});
