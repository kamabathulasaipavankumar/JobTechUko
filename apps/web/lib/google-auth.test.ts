import { afterEach, describe, expect, it, vi } from "vitest";
import { authDestination, authLink } from "./auth-destination";
import { googleMessage } from "./google-errors";

const env = { NEXT_PUBLIC_SITE_URL: "http://localhost:3000" };
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env }));
const { googleEnabled } = await import("./google-auth");

afterEach(() => vi.unstubAllEnvs());

describe("Google rollout", () => {
  for (const flag of [undefined, "false", "TRUE", "true"]) {
    for (const deployment of [undefined, "preview", "development", "production"]) {
      for (const site of ["http://localhost:3000", "https://app.example.test"]) {
        for (const matches of [false, true]) {
          it(`flag ${flag}, deployment ${deployment}, site ${site}, matching host ${matches}`, () => {
            vi.stubEnv("GOOGLE_AUTH_ENABLED", flag);
            vi.stubEnv("VERCEL_ENV", deployment);
            vi.stubEnv("VERCEL", deployment ? "1" : undefined);
            env.NEXT_PUBLIC_SITE_URL = site;
            const host = matches ? new URL(site).host : "preview.example.test";
            const allowed = deployment === "production" ? matches : !deployment && site === "http://localhost:3000";
            expect(googleEnabled(host)).toBe(flag === "true" && allowed);
          });
        }
      }
    }
  }
  it("rejects Vercel without an environment and missing production hosts", () => {
    vi.stubEnv("GOOGLE_AUTH_ENABLED", "true");
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL", "1");
    env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    expect(googleEnabled("localhost:3000")).toBe(false);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(googleEnabled(null)).toBe(false);
  });
});

const id = "8b45ed12-99af-4edb-a522-1045d7071e91";
it.each(["build", "optimize", "edit"])("keeps %s across both links", intent => {
  const destination = authDestination({ intent, source: "upload" });
  expect(destination).toBe("/dashboard?intent=" + intent + (intent === "build" ? "" : "&source=upload"));
  for (const screen of ["login", "signup"] as const) {
    const params = new URL(authLink(screen, destination), "https://app.invalid").searchParams;
    expect(authDestination(Object.fromEntries(params))).toBe(destination);
  }
});
it.each(["//evil.test", "/\\evil.test", "/\n/evil.test", "/auth/callback", "/api/import", "/signup", "/resume/bad", "/login?next=/dashboard"])("rejects %j and falls back to a valid intent", next => {
  expect(authDestination({ next, intent: "edit", source: "paste", body: "discard" })).toBe("/dashboard?intent=edit&source=paste");
});
it("keeps only typed route state and prefers a protected next", () => {
  const editor = "/resume/" + id;
  const resolve = (next: string) => authDestination({ next, intent: "build" });
  expect(resolve(editor + "?view=preview&section=education&email=x#fragment")).toBe(editor + "?view=preview&section=education");
  expect(resolve(editor + "?view=tailoring&job=" + id)).toBe(editor + "?view=tailoring&job=" + id);
  expect(resolve(editor + "?view=oops&section=oops&job=oops")).toBe(editor);
  expect(resolve("/dashboard?intent=edit&next=/login&password=x")).toBe("/dashboard?intent=edit");
  expect(resolve("/resume/import?source=paste&text=discard")).toBe("/resume/import?source=paste");
  expect(authDestination({ next: "https://evil.test" })).toBe("/dashboard");
  expect(googleMessage("__proto__")).toBeUndefined();
});

it("preserves the Jobs landing page without carrying shared content through sign-in", () => {
  expect(authDestination({ next: "/jobs" })).toBe("/jobs");
  expect(authDestination({ next: "/jobs?title=untrusted#description" })).toBe("/jobs");
  expect(authDestination({ next: "/jobs/share" })).toBe("/dashboard");
});
