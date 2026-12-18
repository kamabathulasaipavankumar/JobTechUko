import { expect, it } from "vitest";
import { CoverLetterEditSchema, CoverLetterSchema } from "./schema";
import { coverLetterResourceId } from "./resource";

const id = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const draft = {
  v: 1, jobId: id, paragraphs: ["Opening", "Evidence", "Close"], source: "ai",
  createdAt: "2026-12-17T05:00:00.000Z", editedAt: null,
};

it("stores only editable paragraphs and lifecycle metadata", () => {
  expect(CoverLetterSchema.parse(draft)).toEqual(draft);
  expect(CoverLetterSchema.parse({ ...draft, source: "template", templateReason: "filtered",
    paragraphs: ["Opening", "Evidence", "Fit", "Close"] }).source).toBe("template");
  expect(CoverLetterEditSchema.parse({ paragraphs: draft.paragraphs })).toEqual({ paragraphs: draft.paragraphs });
  expect(CoverLetterEditSchema.safeParse(draft).success).toBe(false);
  for (const patch of [{ v: 2 }, { jobId: "invalid" }, { date: "18 December 2026" }, { header: "Name" },
    { source: "template" }, { templateReason: "chosen" }, { editedAt: "yesterday" }, { createdAt: undefined },
    { paragraphs: ["a", "b"] }, { paragraphs: ["a", "b", " "] }, { paragraphs: ["a", "b", "c\nd"] },
    { paragraphs: Array(5).fill("p") }, { paragraphs: ["a", "b", "字".repeat(5500)] }]) {
    expect(CoverLetterSchema.safeParse({ ...draft, ...patch }).success).toBe(false);
  }
});

it("records which paragraphs of an AI draft came from the free template", () => {
  const letter = { ...draft, paragraphs: ["Opening", "Evidence", "Fit", "Close"], filled: ["evidence", "fit"] };
  expect(CoverLetterSchema.parse(letter)).toEqual(letter);
  for (const filled of [[], ["opening"], ["fit", "fit", "evidence"]]) {
    expect(CoverLetterSchema.safeParse({ ...letter, filled }).success).toBe(false);
  }
  expect(CoverLetterSchema.safeParse({ ...letter, source: "template", templateReason: "filtered" }).success).toBe(false);
});

it("derives the UUIDv5 test vector for this copy and a distinct reservation for other copies", async () => {
  const resource = await coverLetterResourceId(id);
  // Reference value from Python uuid.uuid5(UUID(id), "cover-letter").
  expect(resource).toBe("098a3454-e5fe-5b3a-af01-5bec1716abe5");
  expect(resource).not.toBe(id);
  expect(await coverLetterResourceId(id.toUpperCase())).toBe(resource);
  expect(await coverLetterResourceId("0d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f")).not.toBe(resource);
  await expect(coverLetterResourceId("invalid")).rejects.toThrow();
});
