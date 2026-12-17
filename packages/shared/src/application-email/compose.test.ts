import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { ATTACHED, GREETING, SAFE_LINK_LENGTH, bodyFromLines, composeEmail, gmailLink, mailtoLink, signatureLines } from "./compose";
import { ApplicationEmailEditSchema, ApplicationEmailSchema, draftIsOutdated, type ApplicationEmail } from "./schema";

const resume = ResumeSchema.parse(sampleResume);
const draft: ApplicationEmail = {
  v: 1,
  jobId: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f",
  to: "careers@example-systems.example",
  subject: "Application for Backend Developer - REQ-2041 - Ananya Iyer",
  body: bodyFromLines(["I am applying for the Backend Developer role.", "I am pursuing B.Tech at PSG College of Technology.", "My skills include Node.js and SQL."]),
  includePhone: true,
  source: "ai",
  createdAt: "2026-12-17T05:00:00.000Z",
  editedAt: null,
};

describe("composeEmail", () => {
  it("puts the greeting first and the sentences in two short paragraphs", () => {
    expect(draft.body).toBe(
      `${GREETING}\n\nI am applying for the Backend Developer role. I am pursuing B.Tech at PSG College of Technology.\n\nMy skills include Node.js and SQL.`,
    );
  });

  it("places the attachment sentence immediately before Regards, then name and phone", () => {
    expect(signatureLines(resume, true)).toEqual([ATTACHED, "", "Regards,", "Ananya Iyer", "+91 98765 43210"]);
    const email = composeEmail(draft, resume);
    expect(email.body.endsWith("I have attached my resume for your review.\n\nRegards,\nAnanya Iyer\n+91 98765 43210")).toBe(true);
    expect(email.all).toBe(`To: careers@example-systems.example\nSubject: ${draft.subject}\n\n${email.body}`);
  });

  it("leaves the phone out of every output when unticked", () => {
    const email = composeEmail({ ...draft, includePhone: false }, resume);
    const links = [gmailLink(email), mailtoLink(email)].map((l) => (l.ok ? decodeURIComponent(l.href) : ""));
    for (const text of [email.body, email.all, ...links]) {
      expect(text).not.toMatch(/98765|9876543210/);
      expect(text).toContain("Ananya Iyer");
    }
    const noPhone = ResumeSchema.parse({ ...sampleResume, personal: { ...sampleResume.personal, phone: undefined } });
    expect(signatureLines(noPhone, true)).toEqual([ATTACHED, "", "Regards,", "Ananya Iyer"]);
  });

  it("builds Gmail and mailto links, CRLF line breaks, the address readable", () => {
    const email = composeEmail(draft, resume);
    const gmail = gmailLink(email);
    const mailto = mailtoLink(email);
    expect(gmail.ok && gmail.href.startsWith("https://mail.google.com/mail/?view=cm&fs=1&to=careers%40example-systems.example&su=Application%20for")).toBe(true);
    expect(mailto.ok && mailto.href.startsWith("mailto:careers@example-systems.example?subject=Application%20for%20Backend")).toBe(true);
    expect(mailto.ok && mailto.href).toContain("%0D%0A%0D%0AI%20am%20applying");
    expect(mailto.ok && decodeURIComponent(mailto.href.split("&body=")[1]!)).toBe(email.body.replace(/\n/g, "\r\n"));
    const noTo = mailtoLink(composeEmail({ ...draft, to: null }, resume));
    expect(noTo.ok && noTo.href.startsWith("mailto:?subject=")).toBe(true);
  });

  it("never cuts the text: a link too long is refused (use Copy All)", () => {
    const long = composeEmail({ ...draft, body: `${GREETING}\n\n${"I built REST endpoints in Node.js. ".repeat(50)}` }, resume);
    expect(gmailLink(long)).toEqual({ ok: false, reason: "tooLong" });
    expect(mailtoLink(long)).toEqual({ ok: false, reason: "tooLong" });
    expect(long.body).toContain("I built REST endpoints in Node.js. ".repeat(50).trim());
    expect(encodeURIComponent(long.body).length).toBeGreaterThan(SAFE_LINK_LENGTH);
  });
});

describe("the stored draft", () => {
  it("validates a draft and says why a template was used", () => {
    expect(ApplicationEmailSchema.safeParse(draft).success).toBe(true);
    expect(ApplicationEmailSchema.safeParse({ ...draft, source: "template", templateReason: "quota" }).success).toBe(true);
    expect(ApplicationEmailSchema.safeParse({ ...draft, source: "template" }).success).toBe(false);
    expect(ApplicationEmailSchema.safeParse({ ...draft, templateReason: "chosen" }).success).toBe(false);
  });

  it("refuses a subject with a line break, a bad address and an empty body", () => {
    expect(ApplicationEmailSchema.safeParse({ ...draft, subject: "Hi\r\nBcc: x@y.com" }).success).toBe(false);
    expect(ApplicationEmailSchema.safeParse({ ...draft, to: "not an email" }).success).toBe(false);
    expect(ApplicationEmailSchema.safeParse({ ...draft, body: "   " }).success).toBe(false);
    expect(ApplicationEmailSchema.safeParse({ ...draft, body: "x".repeat(2001) }).success).toBe(false);
  });

  it("an edit may clear the recipient", () => {
    expect(ApplicationEmailEditSchema.parse({ to: "", subject: draft.subject, body: draft.body, includePhone: false }).to).toBeNull();
  });

  it("knows when the resume changed after the draft", () => {
    expect(draftIsOutdated(draft, "2026-12-17T05:00:01.000Z")).toBe(true);
    expect(draftIsOutdated(draft, "2026-12-17T04:59:59.000Z")).toBe(false);
    expect(draftIsOutdated(draft, draft.createdAt)).toBe(false);
  });
});
