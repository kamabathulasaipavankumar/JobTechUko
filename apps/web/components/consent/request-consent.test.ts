import { expect, it, vi } from "vitest";
import { aiErrorCode } from "@/lib/ai/messages";
import { listenForConsent, requestConsent } from "./request-consent";

it("opens the consent prompt for a quota refusal and leaves other errors alone", () => {
  const target = new EventTarget();
  const open = vi.fn();
  const stop = listenForConsent(open, target);
  const code = aiErrorCode({ name: "QuotaError", reason: "consent_required" });
  expect(requestConsent("quota:user_daily_cap", target)).toBe(false);
  expect(open).not.toHaveBeenCalled();
  expect(requestConsent(code, target)).toBe(true);
  expect(open).toHaveBeenCalledOnce();
  expect(requestConsent("consent_required", target)).toBe(true);
  expect(open).toHaveBeenCalledTimes(2);
  stop();
  requestConsent(code, target);
  expect(open).toHaveBeenCalledTimes(2);
});
