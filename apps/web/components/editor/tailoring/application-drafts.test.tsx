// @vitest-environment happy-dom
import {
  ApplicationEmailSchema,
  composeEmail,
  ResumeSchema,
  sampleResume,
  signatureLines,
  type ApplicationEmail,
  type TemplateReason,
} from "@jobtechuko/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailContext } from "@/lib/application-email/context";

/**
 * The "Application email" card on a tailored copy, in a DOM: the empty
 * state, both buttons and their cost, the AI progress dialog and Cancel, the
 * 409 message, the "AI wasn't used" notices, autosave (Saving / Saved /
 * Retry / a newer draft), Copy, the phone toggle, Delete, the stale-resume
 * notice and the long-link fallback.
 */

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const actions = vi.hoisted(() => ({
  saveApplicationEmail: vi.fn(),
  deleteApplicationEmail: vi.fn(),
  readApplicationEmail: vi.fn(),
}));
vi.mock("@/app/(app)/resume/[id]/email-actions", () => actions);
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const { ApplicationDrafts } = await import("./application-drafts");
const M = await import("./email-messages");

const ID = "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f";
const doc = ResumeSchema.parse(sampleResume);
const CREATED = "2026-12-17T10:00:00.000Z";
const draftOf = (patch: Partial<ApplicationEmail> = {}): ApplicationEmail =>
  ApplicationEmailSchema.parse({
    v: 1,
    jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c",
    to: "careers@example-systems.example",
    subject: "Application for Backend Developer - Ananya Iyer",
    body: "Dear Hiring Manager,\n\nI would like to apply for the Backend Developer role at Example Systems Pvt Ltd.",
    includePhone: true,
    source: "ai",
    createdAt: CREATED,
    editedAt: null,
    ...patch,
  });
const context = (patch: Partial<EmailContext> = {}): EmailContext => ({
  draft: null,
  updatedAt: "2026-12-17T09:00:00.000Z",
  jobAvailable: true,
  candidates: ["careers@example-systems.example", "hr@example-systems.example"],
  prefill: null,
  company: "Example Systems Pvt Ltd",
  feeWarning: null,
  usage: { used: 1, limit: 5, credits: 0, nextReset: "2027-01-01" },
  ...patch,
});

const flushAndWait = vi.fn(async () => true);
const onDownloadPdf = vi.fn();
function renderCard(email: EmailContext = context(), resumeSavedAt: string | null = null) {
  return render(
    <ApplicationDrafts
      resumeId={ID}
      doc={doc}
      email={email}
      resumeSavedAt={resumeSavedAt}
      flushAndWait={flushAndWait}
      onDownloadPdf={onDownloadPdf}
    />,
  );
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fetchMock = vi.fn();
const writeText = vi.fn<(text: string) => Promise<void>>(async () => undefined);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement | HTMLTextAreaElement;
const click = async (el: Element) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
async function menu(name: RegExp) {
  const opener = button("More email actions");
  fireEvent.keyDown(opener, { key: "ArrowDown" });
  await click(await screen.findByRole("menuitem", { name }));
}
const sentBody = () => JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string) as Record<string, unknown>;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  actions.saveApplicationEmail.mockResolvedValue({ ok: true, savedAt: "2026-12-17T10:05:00.000Z" });
  actions.deleteApplicationEmail.mockResolvedValue({ ok: true });
  actions.readApplicationEmail.mockResolvedValue({ ok: true, draft: null });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("no draft yet", () => {
  it("is labelled Application email, with one helper line, To, both buttons and their cost", () => {
    renderCard();
    expect(screen.getByRole("heading", { level: 2, name: "Application email" })).toBeTruthy();
    expect(button("Collapse application email")).toBeTruthy();
    expect(field("To (optional)").value).toBe(""); // two addresses: never prefilled
    expect(button("Use free template").getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByText("Unlimited")).toBeTruthy();
    expect(screen.getByText("Uses 1 AI draft · 4 left")).toBeTruthy();
    // Outline only: "Tailor to job" stays the only primary button.
    for (const name of ["Use free template", "Draft with AI"]) expect(button(name).className).not.toMatch(/\bbg-primary\b/);
  });

  it("a safe prefill fills To; an address found in the job post fills it with one tap", async () => {
    renderCard(context({ prefill: "careers@example-systems.example", candidates: ["careers@example-systems.example"] }));
    expect(field("To (optional)").value).toBe("careers@example-systems.example");
    cleanup();
    renderCard();
    await click(button("Use hr@example-systems.example"));
    expect(field("To (optional)").value).toBe("hr@example-systems.example");
  });

  it("with no AI drafts left, Draft with AI is off and says when they reset; the template stays", () => {
    renderCard(context({ usage: { used: 5, limit: 5, credits: 0, nextReset: "2027-01-01" } }));
    expect((button("Draft with AI") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/AI drafts are used up\. They reset on/)).toBeTruthy();
    expect((button("Use free template") as HTMLButtonElement).disabled).toBe(false);
  });

  it("a deleted job: neither button works, and it says why", () => {
    renderCard(context({ jobAvailable: false, candidates: [] }));
    expect((button("Use free template") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Draft with AI") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(M.JOB_GONE)).toBeTruthy();
  });

  it("own address in To before drafting: the note shows and Free template still works", async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: true, draft: draftOf({ to: doc.personal.email, source: "template", templateReason: "chosen" }) }));
    renderCard();
    expect(field("To (optional)").getAttribute("autocomplete")).toBe("off");
    fireEvent.change(field("To (optional)"), { target: { value: ` ${doc.personal.email} ` } });
    expect(screen.getByText(M.OWN_ADDRESS)).toBeTruthy();
    fireEvent.change(field("To (optional)"), { target: { value: "careers@example-systems.example" } });
    expect(screen.queryByText(M.OWN_ADDRESS)).toBeNull();
    fireEvent.change(field("To (optional)"), { target: { value: doc.personal.email } });
    await click(button("Use free template"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses an unfinished address in To before sending anything", async () => {
    renderCard();
    fireEvent.change(field("To (optional)"), { target: { value: "hr@" } });
    await click(button("Use free template"));
    expect(screen.getByText(M.BAD_TO)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("drafting", () => {
  it("Free template: saves the resume first, sends the recipient and the phone default, shows the draft", async () => {
    fetchMock.mockResolvedValue(json({ ok: true, draft: draftOf({ source: "template", templateReason: "chosen" }) }));
    renderCard();
    await click(button("Use careers@example-systems.example"));
    await click(button("Use free template"));
    expect(flushAndWait).toHaveBeenCalled();
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/resume/${ID}/application-email`);
    expect(sentBody()).toEqual({ mode: "template", to: "careers@example-systems.example", includePhone: true });
    expect(field("Subject").value).toBe("Application for Backend Developer - Ananya Iyer");
    expect(screen.queryByText(/AI wasn't used/)).toBeNull(); // the student chose it
    expect(screen.queryByRole("dialog")).toBeNull(); // no progress dialog for the template
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("an unsaved resume stops it before the request", async () => {
    flushAndWait.mockResolvedValueOnce(false);
    renderCard();
    await click(button("Use free template"));
    expect(screen.getByRole("alert").textContent).toContain(M.RESUME_NOT_SAVED);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Draft with AI shows the progress dialog with Cancel and its note, then the draft (usage refreshed)", async () => {
    let answer!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (answer = resolve)));
    renderCard();
    await click(button("Draft with AI"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Drafting your email" })).toBeTruthy();
    expect(within(dialog).getByText(new RegExp(M.CANCEL_NOTE.replace(/[.']/g, ".")))).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(sentBody().mode).toBe("ai");
    await act(async () => answer(json({ ok: true, draft: draftOf() })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(field("Message").value).toContain("I would like to apply");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("409: says a draft is already being generated, and stores nothing", async () => {
    fetchMock.mockResolvedValue(json({ ok: false, error: "An email for this resume is already being drafted.", code: "in_progress" }, 409));
    renderCard();
    await click(button("Draft with AI"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(M.IN_PROGRESS));
    expect(screen.queryByLabelText("Subject")).toBeNull();
  });

  it.each(["quota", "ai_off", "filtered", "error"] as const)(
    "a template from a Draft with AI request (%s) says AI wasn't used and no allowance was used",
    async (reason: Exclude<TemplateReason, "chosen">) => {
      fetchMock.mockResolvedValue(json({ ok: true, draft: draftOf({ source: "template", templateReason: reason }) }));
      renderCard();
      await click(button("Draft with AI"));
      const note = await waitFor(() => document.querySelector(`[data-email-fallback=${reason}]`)!);
      const text = note.textContent!;
      expect(text).toContain("AI wasn't used.");
      expect(text).toContain(M.FALLBACK[reason]);
      expect(text).toContain("No allowance was used.");
      const label = document.querySelector("[data-email-source]")!;
      expect(label.textContent).toBe(`${M.SOURCE_LABEL.template} AI wasn't used: ${M.FALLBACK_SHORT[reason]}`);
      if (reason === "filtered") {
        expect(label.textContent).toContain("AI wasn't used: AI draft didn't pass our checks");
        expect(text).toContain("The AI's draft said things your resume doesn't show"); // the full note still explains it
      }
    },
  );

  it.each([
    ["ai", undefined, "Drafted with AI"],
    ["template", "chosen", "Free template"],
  ] as const)("labels a %s draft \"%s\" with no fallback reason", (source, templateReason, label) => {
    renderCard(context({ draft: draftOf({ source, templateReason }) }));
    const el = document.querySelector("[data-email-source]")!;
    expect(el.textContent!.trim()).toBe(label);
    expect(screen.queryByText(/AI wasn't used/)).toBeNull();
  });

  function abortableFetch() {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))),
    );
  }

  it("Cancel after the model finished: the saved draft is read again and shown (it was counted)", async () => {
    abortableFetch();
    actions.readApplicationEmail.mockResolvedValue({ ok: true, draft: draftOf({ createdAt: "2026-12-17T10:01:00.000Z" }) });
    renderCard();
    await click(button("Draft with AI"));
    await click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(actions.readApplicationEmail).toHaveBeenCalledWith(ID));
    await waitFor(() => expect(screen.getByLabelText("Subject")).toBeTruthy());
    expect(toast.info).toHaveBeenCalledWith(M.SAVED_ANYWAY);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cancel before it finished: nothing saved, and it says so", async () => {
    abortableFetch();
    renderCard();
    await click(button("Draft with AI"));
    await click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(M.CANCELLED));
    expect(screen.queryByLabelText("Subject")).toBeNull();
  });

  it("Draft again over an edited draft asks first", async () => {
    renderCard(context({ draft: draftOf({ editedAt: "2026-12-17T10:02:00.000Z" }) }));
    await menu(/Use free template/);
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    expect(screen.getByText("Replace this draft?")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a draft", () => {
  it("has labelled To, Subject and Body, and the phone in the signature by default", () => {
    renderCard(context({ draft: draftOf() }));
    expect(field("To (optional)").value).toBe("careers@example-systems.example");
    expect(field("Subject").value).toContain("Application for");
    expect(field("Message").value).toContain("Dear Hiring Manager");
    const toggle = screen.getByRole("checkbox", { name: /Include my phone number/ }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    expect(document.querySelector("[data-email-signature]")!.textContent).toBe(signatureLines(doc, true).join("\n"));
  });

  const advanceSave = async (ms = 1000) => {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  };

  it("autosaves an edit on this draft (its createdAt): Saving…, then Saved, in a live region", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    renderCard(context({ draft: draftOf() }));
    const status = () => document.querySelector("[data-email-save]")!;
    expect(status().getAttribute("aria-live")).toBe("polite");
    fireEvent.change(field("Subject"), { target: { value: "Application for Backend Developer" } });
    expect(status().textContent).toBe("Saving…");
    await advanceSave();
    expect(actions.saveApplicationEmail).toHaveBeenCalled();
    expect(actions.saveApplicationEmail).toHaveBeenCalledWith(ID, CREATED, {
      to: "careers@example-systems.example",
      subject: "Application for Backend Developer",
      body: draftOf().body,
      includePhone: true,
    });
    expect(status().textContent).toBe("Saved");
  });

  it("a failed save offers Retry", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    actions.saveApplicationEmail.mockResolvedValueOnce({ ok: false, error: "Couldn't save." });
    renderCard(context({ draft: draftOf() }));
    fireEvent.change(field("Message"), { target: { value: `${draftOf().body} More.` } });
    await advanceSave();
    expect(button("Retry")).toBeTruthy();
    await click(button("Retry"));
    expect(actions.saveApplicationEmail).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[data-email-save]")!.textContent).toBe("Saved");
  });

  it("a newer draft elsewhere: says so and offers Reload; no more saves", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    actions.saveApplicationEmail.mockResolvedValue({ ok: false, error: "replaced", code: "replaced" });
    renderCard(context({ draft: draftOf() }));
    fireEvent.change(field("Message"), { target: { value: `${draftOf().body} More.` } });
    await advanceSave();
    expect(screen.getByText(M.REPLACED)).toBeTruthy();
    expect(button("Reload")).toBeTruthy();
    fireEvent.change(field("Message"), { target: { value: `${draftOf().body} Even more.` } });
    await advanceSave(1200);
    expect(actions.saveApplicationEmail).toHaveBeenCalledTimes(1);
  });

  it("an invalid field isn't saved and shows its error after leaving it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    renderCard(context({ draft: draftOf() }));
    fireEvent.change(field("Subject"), { target: { value: "" } });
    fireEvent.blur(field("Subject"));
    expect(screen.getByText("Write a subject on one line.")).toBeTruthy();
    expect(field("Subject").getAttribute("aria-invalid")).toBe("true");
    await advanceSave(1200);
    expect(actions.saveApplicationEmail).not.toHaveBeenCalled();
  });

  it("the phone toggle removes the phone from the signature and from what Copy and the links carry", async () => {
    renderCard(context({ draft: draftOf() }));
    await click(screen.getByRole("checkbox", { name: /Include my phone number/ }));
    expect(document.querySelector("[data-email-signature]")!.textContent).toBe(signatureLines(doc, false).join("\n"));
    await click(button("Copy Message"));
    expect(writeText).toHaveBeenLastCalledWith(composeEmail({ ...draftOf(), includePhone: false }, doc).body);
    expect(writeText.mock.lastCall![0]).not.toContain("98765");
  });

  it("Copy Subject, Copy Message and Copy all copy the whole text, each with a toast", async () => {
    renderCard(context({ draft: draftOf() }));
    const composed = composeEmail(draftOf(), doc);
    await click(button("Copy Subject"));
    expect(writeText).toHaveBeenLastCalledWith(composed.subject);
    await click(button("Copy Message"));
    expect(writeText).toHaveBeenLastCalledWith(composed.body);
    expect(composed.body).toContain(`\n\n${signatureLines(doc, true).join("\n")}`); // the signature comes along
    await click(button("Copy all"));
    expect(writeText).toHaveBeenLastCalledWith(composed.all);
    expect(composed.all.endsWith(signatureLines(doc, true).join("\n"))).toBe(true);
    expect(toast.success).toHaveBeenCalledTimes(3);
  });

  it("the send steps: download the PDF, open the email app, paste, attach it yourself", async () => {
    renderCard(context({ draft: draftOf() }));
    await click(button("Download PDF"));
    expect(onDownloadPdf).toHaveBeenCalled();
    const gmail = screen.getByRole("link", { name: /Gmail/ }) as HTMLAnchorElement;
    expect(gmail.href).toMatch(/^https:\/\/mail\.google\.com\//);
    expect(gmail.rel).toBe("noopener noreferrer");
    expect((screen.getByRole("link", { name: "Mail app" }) as HTMLAnchorElement).href).toMatch(/^mailto:careers@example-systems\.example\?/);
    expect(screen.getByText(/never sends email for you/)).toBeTruthy();
  });

  it("a body too long for a link: both open buttons are off (never cut), Copy all still works", () => {
    const long = `Dear Hiring Manager,\n\n${"I built and tested the order service end to end. ".repeat(40).trim()}`;
    renderCard(context({ draft: draftOf({ body: long }) }));
    expect((button("Gmail") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Mail app") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(M.TOO_LONG)).toBeTruthy();
    expect(field("Message").value).toBe(long); // the shown text is never cut
  });

  it("Delete asks in an alertdialog, then clears the draft (this draft's createdAt) and focuses the heading", async () => {
    renderCard(context({ draft: draftOf() }));
    await menu(/Delete draft/);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Delete this email draft?")).toBeTruthy();
    await click(within(dialog).getByRole("button", { name: "Delete draft" }));
    expect(actions.deleteApplicationEmail).toHaveBeenCalledWith(ID, CREATED);
    await waitFor(() => expect(screen.queryByLabelText("Subject")).toBeNull());
    expect(toast.success).toHaveBeenCalledWith("Email draft deleted.");
    expect(document.activeElement?.textContent).toBe("Application email");
  });

  it("'Your resume changed after this draft was made' when the copy was saved after the draft", () => {
    renderCard(context({ draft: draftOf() }));
    expect(screen.queryByText(M.OUTDATED)).toBeNull();
    cleanup();
    renderCard(context({ draft: draftOf(), updatedAt: "2026-12-17T11:00:00.000Z" }));
    expect(screen.getByText(M.OUTDATED)).toBeTruthy();
    cleanup();
    renderCard(context({ draft: draftOf() }), "2026-12-17T10:30:00.000Z"); // an autosave in this session
    expect(screen.getByText(M.OUTDATED)).toBeTruthy();
  });

  it("warns about a personal mailbox for a named company, and a job post asking for money", () => {
    renderCard(context({ draft: draftOf({ to: "hiring.example@gmail.com" }), feeWarning: "This job post asks for money." }));
    expect(screen.getByText(/This is a personal email address \(gmail\.com\)/)).toBeTruthy();
    expect(screen.getByText("This job post asks for money.")).toBeTruthy();
    expect(screen.queryByText(M.OWN_ADDRESS)).toBeNull();
  });

  it("To is the student's own address (any case): a gentle note instead of the personal-mailbox warning; nothing blocked", async () => {
    const own = doc.personal.email.toUpperCase();
    renderCard(context({ draft: draftOf({ to: own }) }));
    const note = screen.getByText(M.OWN_ADDRESS).closest("[role=note]")!;
    expect(note).toBeTruthy();
    expect(field("To (optional)").getAttribute("aria-describedby")).toContain(note.id);
    expect(field("To (optional)").getAttribute("aria-invalid")).not.toBe("true");
    expect(field("To (optional)").getAttribute("autocomplete")).toBe("off");
    expect(screen.queryByText(/This is a personal email address/)).toBeNull();
    expect(screen.getByRole("link", { name: /Gmail/ })).toBeTruthy(); // still sendable
  });
});

it("sends an explicit clear and never restores a saved blank recipient", async () => {
  const prefill = "careers@example.test";
  const draft = draftOf({ to: null });
  fetchMock.mockResolvedValueOnce(json({ ok: true, draft }));
  renderCard(context({ prefill }));
  expect(field("To (optional)").value).toBe(prefill);
  fireEvent.change(field("To (optional)"), { target: { value: "" } });
  await click(button("Use free template"));
  expect(sentBody().to).toBe("");
  cleanup();
  renderCard(context({ prefill, draft }));
  expect(field("To (optional)").value).toBe("");
  for (const link of screen.getAllByRole("link")) expect(decodeURIComponent(link.getAttribute("href")!)).not.toContain(prefill);
  await click(button("Copy all"));
  expect(writeText.mock.calls[0]![0]).not.toContain(prefill);
});

async function replaceWithAI() {
  await menu(/Regenerate with AI/);
  await click(button("Replace it"));
}

it("blocks regeneration on failed save until a successful retry", async () => {
  renderCard(context({ draft: draftOf() }));
  actions.saveApplicationEmail.mockResolvedValueOnce({ ok: false, error: "offline" });
  fireEvent.change(field("Subject"), { target: { value: "Edited subject" } });
  await replaceWithAI();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(field("Subject").value).toBe("Edited subject");
  await click(button("Retry"));
  await waitFor(() => expect(screen.getByText("Saved")).toBeTruthy());
  fetchMock.mockResolvedValueOnce(json({ ok: true, draft: draftOf() }));
  await replaceWithAI();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("keeps invalid edits without requesting another generation", async () => {
  renderCard(context({ draft: draftOf() }));
  fireEvent.change(field("To (optional)"), { target: { value: "unfinished@" } });
  await replaceWithAI();
  expect(field("To (optional)").value).toBe("unfinished@");
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.getByText(/Draft unchanged/)).toBeTruthy();
});

it("confirms an untouched draft with cost, cancels intact and keeps preferences on replacement", async () => {
  const draft = draftOf({ to: "selected@example.test", includePhone: false });
  renderCard(context({ draft }));
  await menu(/Regenerate with AI/);
  expect(screen.getByRole("alertdialog").textContent).toContain("Uses 1 AI draft (4 left)");
  await click(button("Keep my draft"));
  expect(fetchMock).not.toHaveBeenCalled();
  expect(field("Subject").value).toBe(draft.subject);
  expect(field("Message").value).toBe(draft.body);
  fetchMock.mockResolvedValueOnce(json({ ok: true, draft }));
  await replaceWithAI();
  expect(sentBody()).toMatchObject({ to: draft.to, includePhone: false });
});

it("opens a collapsed card from the toast and focuses the heading", async () => {
  const { focusApplicationDrafts } = await import("@/lib/application-email/open-drafts");
  renderCard(context({ role: "Engineer", candidates: ["one@example.test"] }));
  expect(screen.getByText("Engineer · Example Systems Pvt Ltd")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Use one@/ })).toBeNull();
  await click(button("Collapse application email"));
  await act(async () => { focusApplicationDrafts(); });
  expect(button("Collapse application email").getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement?.textContent).toBe("Application email");
});

it("shows the stale-generation conflict separately from a pending request", async () => {
  fetchMock.mockResolvedValueOnce(json({ ok: false, code: "replaced", error: "A newer draft was made in another tab. Reload to see it." }, 409));
  renderCard();
  await click(button("Draft with AI"));
  expect(screen.getByText(/A newer draft was made/)).toBeTruthy();
});

it("keeps the heading and offers Reload instead of generating over an unreadable draft", async () => {
  await act(async () => {
    render(<ApplicationDrafts resumeId={ID} doc={doc} email={context()} drafts={Promise.resolve(null)}
      resumeSavedAt={null} flushAndWait={async () => true} onDownloadPdf={vi.fn()} />);
  });
  expect(screen.getByRole("heading", { name: "Application email" })).toBeTruthy();
  expect(button("Reload")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Draft with AI|Use free template/ })).toBeNull();
});
