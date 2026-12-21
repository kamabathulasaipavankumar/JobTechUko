// @vitest-environment happy-dom
import { ResumeSchema, sampleResume, type CoverLetter } from "@jobtechuko/shared";
import { letterForResume, LETTER_OVERFLOW } from "@jobtechuko/templates";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const actions = vi.hoisted(() => ({ readCoverLetter: vi.fn(), saveCoverLetter: vi.fn(), deleteCoverLetter: vi.fn() }));
vi.mock("@/app/(app)/resume/[id]/cover-letter-actions", () => actions);
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), info: vi.fn() }) }));
const { CoverLetterCard } = await import("./cover-letter-card");

const doc = ResumeSchema.parse(sampleResume);
const initial: CoverLetter = { v: 1, source: "ai", jobId: "job", createdAt: "2026-01-01T00:00:00Z", editedAt: null,
  paragraphs: ["Opening.", "Evidence.", "Closing."], filled: ["fit"] };
const savedAt = "2026-01-02T00:00:00Z";
const fetchMock = vi.fn();
const writeText = vi.fn();
const flush = vi.fn();
const button = (name: string) => screen.getByRole("button", { name });
const paragraph = () => screen.getByLabelText("Paragraph 2") as HTMLTextAreaElement;
const edit = (value: string) => fireEvent.change(paragraph(), { target: { value } });
const click = async (el: Element) => act(async () => { fireEvent.click(el); });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
function card(draft: CoverLetter | null = initial, jobAvailable = true) {
  const email = { draft: null, updatedAt: savedAt, jobAvailable, candidates: [], prefill: null, feeWarning: null,
    company: jobAvailable ? "Example" : null, role: "Developer", usage: { used: 2, limit: 5, credits: 0, nextReset: "2027-01-01" } };
  render(<CoverLetterCard initial={draft} resumeId="copy" doc={doc} email={email} resumeSavedAt={null} flushAndWait={flush} />);
}
async function menu(name: RegExp) {
  fireEvent.keyDown(button("More cover letter actions"), { key: "ArrowDown" });
  await click(await screen.findByRole("menuitem", { name }));
  return within(await screen.findByRole("alertdialog"));
}
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  actions.saveCoverLetter.mockResolvedValue({ ok: true, savedAt });
  actions.deleteCoverLetter.mockResolvedValue({ ok: true });
  flush.mockResolvedValue(true);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

it("collapses, shows the shared cost and generates a free draft with the exact header and editable paragraphs", async () => {
  card(null);
  await click(button("Collapse cover letter"));
  expect(screen.queryByRole("button", { name: "Draft with AI" })).toBeNull();
  await click(button("Expand cover letter"));
  expect(screen.getByText("Uses 1 AI draft · 3 left")).toBeTruthy();
  fetchMock.mockResolvedValue(json({ ok: true, draft: { ...initial, source: "template", templateReason: "chosen", filled: undefined } }));
  await click(button("Use free template"));
  expect(screen.getByText("Free template")).toBeTruthy();
  expect(screen.getByText("Subject: Application for Developer")).toBeTruthy();
  expect(screen.getByText("Hiring Manager")).toBeTruthy();
  expect(screen.getByText(letterForResume(doc, initial).date)).toBeTruthy();
  expect(screen.getAllByRole("textbox")).toHaveLength(3);
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Cover letter" }));
});

it("shows the partial source, outdated notice and exact copy including edits", async () => {
  card();
  expect(screen.getByText("Drafted with AI · some parts from the free template")).toBeTruthy();
  expect(screen.getByText(/Your resume changed after this letter/)).toBeTruthy();
  edit("Revised.");
  await click(button("Copy text"));
  expect(writeText).toHaveBeenCalledWith(letterForResume(doc, { paragraphs: ["Opening.", "Revised.", "Closing."] }, "Example", undefined, "Developer").text);
});

it.each(["ai_off", "quota", "filtered", "error"] as const)("explains %s without charging", reason => {
  card({ v: 1, jobId: "job", source: "template", templateReason: reason, paragraphs: initial.paragraphs, createdAt: initial.createdAt, editedAt: null });
  expect(screen.getByText(/No allowance was used/)).toBeTruthy();
});

it("requires replacement confirmation, keeps edits on cancel, flushes before sending both timestamps", async () => {
  card();
  let prompt = await menu(/Regenerate with AI/);
  expect(prompt.getByText(/Uses 1 AI draft \(3 left\)/)).toBeTruthy();
  await click(prompt.getByRole("button", { name: "Keep my letter" }));
  expect(fetchMock).not.toHaveBeenCalled();
  edit("Updated.");
  prompt = await menu(/Use free template/);
  fetchMock.mockResolvedValue(json({ ok: false, code: "replaced", error: "Newer letter. Reload." }, 409));
  await click(prompt.getByRole("button", { name: "Replace it" }));
  expect(actions.saveCoverLetter).toHaveBeenCalledWith("copy", initial.createdAt, { paragraphs: ["Opening.", "Updated.", "Closing."] });
  expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ mode: "template", previousCreatedAt: initial.createdAt, previousEditedAt: savedAt });
  expect(screen.getByText("Newer letter. Reload.")).toBeTruthy();
  expect(paragraph().value).toBe("Updated.");
});

it("stops on save failure, supports Retry and confirms deletion", async () => {
  card();
  actions.saveCoverLetter.mockResolvedValueOnce({ ok: false, error: "Offline" });
  edit("Unsaved.");
  const prompt = await menu(/Regenerate/);
  await click(prompt.getByRole("button", { name: "Replace it" }));
  expect(fetchMock).not.toHaveBeenCalled();
  expect(paragraph().value).toBe("Unsaved.");
  await click(button("Retry"));
  await screen.findByText("Saved");
  const remove = await menu(/Delete letter/);
  expect(actions.deleteCoverLetter).not.toHaveBeenCalled();
  await click(remove.getByRole("button", { name: "Delete letter" }));
  expect(actions.deleteCoverLetter).toHaveBeenCalledWith("copy", initial.createdAt);
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("does not discard invalid edits on Delete", async () => {
  card();
  edit("");
  const remove = await menu(/Delete letter/);
  await click(remove.getByRole("button", { name: "Delete letter" }));
  expect(actions.deleteCoverLetter).not.toHaveBeenCalled();
  expect(paragraph().value).toBe("");
});

it("keeps editing and copying available after job deletion and PDF overflow", async () => {
  card(initial, false);
  expect(screen.getByText(/job was deleted/)).toBeTruthy();
  edit("Long draft.");
  fetchMock.mockResolvedValue(json({ error: LETTER_OVERFLOW }, 422));
  await click(button("Download PDF"));
  expect(screen.getByText(LETTER_OVERFLOW)).toBeTruthy();
  expect(paragraph().value).toBe("Long draft.");
  fetchMock.mockResolvedValue(json({ error: "Reload." }, 409));
  await click(button("Download Word (.docx)"));
  expect(fetchMock.mock.calls.at(-1)?.[0]).toContain("/docx?version=" + encodeURIComponent(savedAt));
  await click(button("Copy text"));
  expect(writeText).toHaveBeenCalledOnce();
  fireEvent.keyDown(button("More cover letter actions"), { key: "ArrowDown" });
  expect((await screen.findByRole("menuitem", { name: /Regenerate/ })).getAttribute("aria-disabled")).toBe("true");
});

it("re-reads a completed letter after Cancel", async () => {
  card(null);
  fetchMock.mockImplementation((_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error()))));
  actions.readCoverLetter.mockResolvedValue({ ok: true, draft: initial });
  await click(button("Draft with AI"));
  const dialog = await screen.findByRole("dialog", { name: "Drafting your cover letter" });
  await click(within(dialog).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(actions.readCoverLetter).toHaveBeenCalledWith("copy"));
  expect(paragraph().value).toBe("Evidence.");
});

it("opens consent on a stale consent version", async () => {
  card(null);
  const consent = vi.fn();
  window.addEventListener("jobtechuko:consent-required", consent, { once: true });
  fetchMock.mockResolvedValue(json({ ok: false, code: "quota:consent_required" }, 403));
  await click(button("Draft with AI"));
  expect(consent).toHaveBeenCalledOnce();
});
