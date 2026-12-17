import { describe, expect, it } from "vitest";
import { JD_SCAM, JD_WITH_EMAIL } from "../fixtures/application-email-jds";
import { FREE_MAIL_DOMAINS, feeMentions, isFreeMailAddress, scamWarnings } from "./scam";

describe("scam warnings", () => {
  it("warns about a personal mailbox only when the job post names a company", () => {
    expect(isFreeMailAddress("HR.Example@Gmail.com")).toBe(true);
    expect(isFreeMailAddress("hr@example-systems.example")).toBe(false);
    expect(isFreeMailAddress("hr@zoho.com")).toBe(false); // companies use Zoho for their own domains
    expect(FREE_MAIL_DOMAINS).toContain("rediffmail.com");
    const [warning] = scamWarnings({ recipient: "hr.example@gmail.com", jd: "Backend role", company: "Example Systems" });
    expect(warning).toMatchObject({ kind: "freeMail", domain: "gmail.com", company: "Example Systems" });
    expect(warning!.message).toMatch(/personal email address \(gmail\.com\).*Example Systems/);
    expect(scamWarnings({ recipient: "hr.example@gmail.com", jd: "Backend role", company: null })).toEqual([]);
    expect(scamWarnings({ recipient: "careers@example-systems.example", jd: JD_WITH_EMAIL, company: "Example Systems" })).toEqual([]);
  });

  it("warns when a job post asks for money", () => {
    for (const text of [
      "Pay a registration fee of Rs. 500 to book your slot.",
      "A refundable security deposit is collected at joining.",
      "Candidates must deposit ₹2,000 for the training kit.",
      "Training charges apply for selected candidates.",
      "Please pay Rs. 999 through the link.",
      "Send the amount via UPI to confirm your interview.",
    ]) {
      expect(feeMentions(text), text).not.toEqual([]);
    }
  });

  it("ignores wording that says the opposite, and UPI as a skill", () => {
    for (const text of [
      "We never charge any registration fee.",
      "There is no application fee.",
      "Training fee reimbursement for certifications.",
      "Experience with UPI integration and Paytm APIs is a plus.",
      "Built a UPI reconciliation dashboard.",
      "Salary: ₹6 LPA. Pay scale as per industry.",
    ]) {
      expect(feeMentions(text), text).toEqual([]);
    }
  });

  it("gives both warnings for the scam job post, in plain words", () => {
    const warnings = scamWarnings({ recipient: "hr.examplesystems@gmail.com", jd: JD_SCAM, company: "Example Systems Pvt Ltd" });
    expect(warnings.map((w) => w.kind)).toEqual(["freeMail", "fee"]);
    expect(warnings[1]!.message).toMatch(/^This job post asks for money \("security deposit"\)\. Genuine employers don't charge you/);
  });
});
