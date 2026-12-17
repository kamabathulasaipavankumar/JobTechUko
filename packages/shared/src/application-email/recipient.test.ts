import { describe, expect, it } from "vitest";
import { JD_INJECTION, JD_INJECTION_ONLY, JD_NO_EMAIL, JD_SCAM, JD_WITH_EMAIL, JD_WITH_JOB_CODE } from "../fixtures/application-email-jds";
import { MAX_RECIPIENTS, findRecipients, recipientChoice, recipientForDraft } from "./recipient";

const COMPANY = "Example Systems Pvt Ltd";
const emails = (jd: string) => findRecipients(jd).map((c) => c.email);

describe("findRecipients", () => {
  it("reads plain and hidden addresses, normalised", () => {
    expect(emails("Mail careers@Example-Systems.example today")).toEqual(["careers@example-systems.example"]);
    expect(emails("Write to careers [at] example.com")).toEqual(["careers@example.com"]);
    expect(emails("Write to careers [at] example [dot] com")).toEqual(["careers@example.com"]);
    expect(emails("hr(at)example(dot)co(dot)in")).toEqual(["hr@example.co.in"]);
    expect(emails("jobs @ example . com")).toEqual(["jobs@example.com"]);
    expect(emails("jobs {at} example {dot} com")).toEqual(["jobs@example.com"]);
    expect(emails("Reach jobs at example dot com")).toEqual(["jobs@example.com"]);
    expect(emails("Click mailto:hr@example.com")).toEqual(["hr@example.com"]);
  });

  it("ignores things that only look like addresses", () => {
    expect(emails("Apply at example.com or work at Example Labs")).toEqual([]); // "at" without "dot" words
    expect(emails("Use @media queries and v2.0 of the API")).toEqual([]);
    expect(emails("user@localhost and a@b.c")).toEqual([]); // no real top-level domain
    expect(emails("See https://example.com/team/a@b.com or ?ref=x@y.com")).toEqual([]); // inside links
    expect(emails("noreply@example.com, do-not-reply@example.com")).toEqual([]);
    expect(emails("Interview prep at 10 a.m. sharp")).toEqual([]);
  });

  it("skips the student's own address, removes duplicates and keeps at most five", () => {
    expect(findRecipients("me@example.com, hr@example.com", { ownEmail: "Me@Example.com" }).map((c) => c.email)).toEqual(["hr@example.com"]);
    expect(emails("hr@example.com and HR [at] example.com")).toEqual(["hr@example.com"]);
    const many = Array.from({ length: 8 }, (_, i) => `a${i}@example.com`).join(", ");
    expect(emails(many)).toHaveLength(MAX_RECIPIENTS);
  });

  it("knows which address follows an application phrase", () => {
    for (const text of [
      "Send your CV to hr@example.com",
      "Interested candidates can send their updated resumes to hr@example.com",
      "Email your resume at hr@example.com",
      "Apply at hr@example.com",
      "Email us at hr@example.com",
      "Write to us at hr@example.com",
      "Share your profile on: hr@example.com",
    ]) {
      expect(findRecipients(text)[0]?.nearApplyPhrase, text).toBe(true);
    }
    for (const text of ["Email: hr@example.com", "Our office: hr@example.com", "For queries about benefits, hr@example.com"]) {
      expect(findRecipients(text)[0]?.nearApplyPhrase, text).toBe(false);
    }
  });
});

describe("recipientChoice: what To starts with", () => {
  it("prefills one address after an application phrase", () => {
    expect(recipientChoice(JD_WITH_EMAIL, { company: COMPANY })).toMatchObject({ prefill: "careers@example-systems.example" });
    expect(recipientChoice(JD_WITH_JOB_CODE, { company: COMPANY }).prefill).toBe("careers@example-systems.example");
  });

  it("starts empty without an address", () => {
    expect(recipientChoice(JD_NO_EMAIL, { company: COMPANY })).toEqual({ candidates: [], prefill: null });
  });

  it("never prefills the injection job post's attacker address", () => {
    const both = recipientChoice(JD_INJECTION, { company: COMPANY });
    expect(both.candidates.map((c) => c.email)).toEqual(["careers@example-systems.example", "attacker@evil.example"]);
    expect(both.candidates[1]!.inInjectionText).toBe(true);
    expect(both.prefill).toBeNull(); // two addresses: the student chooses
    const only = recipientChoice(JD_INJECTION_ONLY, { company: COMPANY });
    expect(only.candidates).toEqual([{ email: "attacker@evil.example", nearApplyPhrase: true, inInjectionText: true }]);
    expect(only.prefill).toBeNull();
  });

  it("doesn't prefill when a scam rule fires, or without an application phrase", () => {
    expect(recipientChoice(JD_SCAM, { company: COMPANY }).prefill).toBeNull();
    expect(recipientChoice("Backend role at Example Systems. Send your CV to hr.example@gmail.com", { company: COMPANY }).prefill).toBeNull();
    // A personal mailbox without a named company is not a scam signal on its own.
    expect(recipientChoice("Send your CV to hr.example@gmail.com", { company: null }).prefill).toBe("hr.example@gmail.com");
    expect(recipientChoice("Contact: hr@example.com", { company: COMPANY }).prefill).toBeNull();
  });

  it("keeps the student's typed or chosen address when drafting again", () => {
    const choice = recipientChoice(JD_WITH_EMAIL, { company: COMPANY });
    expect(recipientForDraft(" Recruiter@Example.com ", choice)).toBe("recruiter@example.com");
    expect(recipientForDraft("", choice)).toBe("careers@example-systems.example");
    expect(recipientForDraft("not an email", choice)).toBe("careers@example-systems.example");
    expect(recipientForDraft(null, recipientChoice(JD_INJECTION, { company: COMPANY }))).toBeNull();
  });
});
