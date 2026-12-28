// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { trackerFingerprint } from "@/lib/tailoring/tracker-fingerprint";
import { clearTailoringSessionsExcept } from "./session-cleanup";
import { sessionKey } from "./tailor-session";

it("fingerprints all three saved inputs without exposing job text", () => {
  const hash = trackerFingerprint("description", "role", "company");
  expect(hash).toMatch(/^[a-f0-9]{64}$/);
  expect(hash).toBe(trackerFingerprint("description", "role", "company"));
  expect(hash).not.toBe(trackerFingerprint("changed", "role", "company"));
  expect(hash).not.toBe(trackerFingerprint("description", "other", "company"));
  expect(hash).not.toBe(trackerFingerprint("description", "role", "other"));
});

it("clears both tailoring namespaces on account switch and logout, preserving unrelated keys", () => {
  const base = sessionKey("a", "resume");
  const other = sessionKey("b", "resume");
  for (const key of [base, other, base + ":tracker:x", other + ":tracker:y", "unrelated"]) {
    sessionStorage.setItem(key, "draft");
  }
  clearTailoringSessionsExcept("a");
  expect(Object.keys(sessionStorage).sort()).toEqual([base, base + ":tracker:x", "unrelated"]);
  clearTailoringSessionsExcept();
  expect(Object.keys(sessionStorage)).toEqual(["unrelated"]);
  sessionStorage.removeItem("unrelated");
});
