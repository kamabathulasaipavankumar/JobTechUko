import { oversizedParagraph } from "@/test/letter-overflow";
import { sampleResume } from "@jobtechuko/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const db = createFakeSupabase();
const render = vi.fn();
const auth = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", async () => ({
  readProfile: (await import("@/test/current-profile")).currentProfile,
  getApiUser: auth,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.client }));
vi.mock("@/lib/tailoring/run", () => ({ loadJob: async () => ({ ok: true, extraction: { role: "Dev", company: "A/B" } }) }));
vi.mock("@jobtechuko/templates/cover-letter-pdf", () => ({ renderCoverLetterPdf: render }));
const { GET } = await import("./route");
const id = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const row = { data: sampleResume, job_id: id, cover_letter: { v: 1, jobId: id, source: "ai",
  createdAt: "2026-12-18T08:00:00Z", editedAt: null, paragraphs: ["Opening", "Private evidence", "Close"] } };
const get = (query = "") => GET(new Request("https://example.org/pdf" + query), { params: Promise.resolve({ id }) });
beforeEach(() => {
  db.reset();
  auth.mockResolvedValue({ id: "owner" });
  render.mockReset().mockResolvedValue({ pdf: Buffer.from("pdf") });
});

it("requires a session and the owner's letter", async () => {
  auth.mockResolvedValueOnce(null);
  expect((await get()).status).toBe(401);
  db.respond({ data: null });
  expect((await get()).status).toBe(404);
  expect(db.queries[0]?.ops).toContainEqual(["eq", "user_id", "owner"]);
  expect(render).not.toHaveBeenCalled();
});

it("uses the live label and still exports after job deletion", async () => {
  db.respond({ data: row }, { data: { ...row, job_id: null } });
  const result = await get();
  expect(result.headers.get("content-disposition")).toContain("Ananya_Iyer_Cover_Letter_A_B_Dev.pdf");
  expect(result.headers.get("cache-control")).toBe("private, no-store");
  expect((await get()).headers.get("content-disposition")).toContain("Ananya_Iyer_Cover_Letter.pdf");
});

it("blocks stale and oversized letters and never returns private exceptions", async () => {
  db.respond({ data: row }, { data: row }, { data: row });
  expect((await get("?version=old")).status).toBe(409);
  render.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("Private evidence"));
  const overflow = await get();
  expect(overflow.status).toBe(422);
  expect(await overflow.text()).toContain("Too long for one page");
  expect(await (await get()).text()).not.toContain("Private evidence");
});

it("protects Word downloads and allows editing an oversized letter in Word", async () => {
  const { GET: word } = await import("../docx/route");
  const download = (query = "") => word(new Request("https://example.org/docx" + query), { params: Promise.resolve({ id }) });
  auth.mockResolvedValueOnce(null);
  expect((await download()).status).toBe(401);
  db.respond({ data: null }, { data: row }, { data: row });
  expect((await download()).status).toBe(404);
  expect(db.queries[0]?.ops).toContainEqual(["eq", "user_id", "owner"]);
  expect((await download("?version=old")).status).toBe(409);
  render.mockResolvedValueOnce(null);
  const response = await download();
  expect(response.headers.get("content-disposition")).toContain("Ananya_Iyer_Cover_Letter_A_B_Dev.docx");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("content-type")).toContain("wordprocessingml.document");
});

it("rejects the browser overflow fixture even with minimal surrounding text", async () => {
  const { renderCoverLetterPdf } = await vi.importActual<typeof import("@jobtechuko/templates/cover-letter-pdf")>(
    "@jobtechuko/templates/cover-letter-pdf",
  );
  render.mockImplementationOnce(renderCoverLetterPdf);
  const letter = { ...row.cover_letter, paragraphs: ["A", oversizedParagraph, "B"] };
  db.respond({ data: { ...row, cover_letter: letter } });
  const response = await get("?version=" + encodeURIComponent(letter.createdAt));
  expect(render).toHaveBeenCalledOnce();
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ error: "Too long for one page — shorten a paragraph" });
});
