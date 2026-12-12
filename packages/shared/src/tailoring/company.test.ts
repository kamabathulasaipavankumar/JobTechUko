import { describe, expect, it } from "vitest";
import { UI_ENGINEER_EXTRACTION, UI_ENGINEER_JD } from "../fixtures/ui-engineer-job";
import { groundExtraction, JobExtractionSchema, splitCompanyLocation } from "./job";

describe("splitCompanyLocation", () => {
  it("strips a trailing location and keeps it as the job's location", () => {
    expect(splitCompanyLocation("Example Systems Pvt Ltd, Bengaluru")).toEqual({ company: "Example Systems Pvt Ltd", location: "Bengaluru" });
    expect(splitCompanyLocation("Example Systems - Hyderabad, India")).toEqual({ company: "Example Systems", location: "Hyderabad, India" });
    expect(splitCompanyLocation("Example Systems – Hyderabad, India")).toEqual({ company: "Example Systems", location: "Hyderabad, India" });
    expect(splitCompanyLocation("Example Labs (Remote)")).toEqual({ company: "Example Labs", location: "Remote" });
    expect(splitCompanyLocation("Example Labs | Pune / Mumbai")).toEqual({ company: "Example Labs", location: "Pune / Mumbai" });
    expect(splitCompanyLocation("Example Labs Pvt. Ltd., Gurugram, Haryana.")).toEqual({ company: "Example Labs Pvt. Ltd.", location: "Gurugram, Haryana." });
  });

  it("leaves names alone: no location, a place in the name, a non-place after a comma", () => {
    expect(splitCompanyLocation("Example Systems Pvt Ltd")).toEqual({ company: "Example Systems Pvt Ltd", location: null });
    expect(splitCompanyLocation("Bangalore Robotics")).toEqual({ company: "Bangalore Robotics", location: null });
    expect(splitCompanyLocation("Example Software, Inc.")).toEqual({ company: "Example Software, Inc.", location: null });
    expect(splitCompanyLocation("Hyderabad")).toEqual({ company: "Hyderabad", location: null });
  });
});

describe("groundExtraction cleans the company (fresh and stored extractions)", () => {
  it("'Example Systems Pvt Ltd, Bengaluru' (the eval's run 2) -> company + location", () => {
    const { extraction } = groundExtraction({ ...UI_ENGINEER_EXTRACTION, company: "Example Systems Pvt Ltd, Bengaluru" }, UI_ENGINEER_JD);
    expect(extraction.company).toBe("Example Systems Pvt Ltd");
    expect(extraction.location).toBe("Bengaluru");
    expect(JobExtractionSchema.safeParse(extraction).success).toBe(true);
  });
  it("an extraction without a location still parses (stored before the field existed)", () => {
    const { extraction } = groundExtraction(UI_ENGINEER_EXTRACTION, UI_ENGINEER_JD);
    expect(extraction.company).toBe(UI_ENGINEER_EXTRACTION.company);
    expect(extraction.location).toBeNull();
    expect(JobExtractionSchema.parse({ ...UI_ENGINEER_EXTRACTION, location: undefined }).location).toBeUndefined();
  });
});
