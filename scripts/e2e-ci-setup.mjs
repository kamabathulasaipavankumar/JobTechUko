// CI only (the `e2e` job in .github/workflows/ci.yml): prepare a throwaway local
// Supabase stack for the Playwright tests.
// 1. Reads the LOCAL stack's URL and keys from `supabase status` (the well-known
//    local development keys) and refuses anything that isn't localhost.
// 2. Creates a fresh, confirmed test user with a random password and puts it on
//    the `internal` plan (high limits, exempt from the global cap), like the
//    dedicated e2e account on the real project.
// 3. Writes apps/web/.env.local (the app's Supabase settings) and
//    apps/web/.env.test.local (E2E_EMAIL / E2E_PASSWORD), both gitignored.
// The AI settings are not written: playwright.config.ts forces the fake provider.
// Never run this against a real project; it can't, because of the localhost check.
import { CURRENT_CONSENT_VERSION } from "../packages/shared/src/schemas/consent.ts";
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "apps/web");
// supabase-js is a dependency of the web app, not of the repo root.
const { createClient } = createRequire(path.join(web, "package.json"))("@supabase/supabase-js");

const out = execSync("pnpm exec supabase status -o json", { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const status = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
const url = status.API_URL;
const secretKey = status.SECRET_KEY;
const publishableKey = status.PUBLISHABLE_KEY;
if (!url || !secretKey || !publishableKey) throw new Error("Local Supabase isn't running (no API_URL / keys from `supabase status`).");
const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") throw new Error(`e2e-ci-setup only runs against a local stack, not ${host}.`);

const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const email = `e2e-${randomUUID()}@example.test`;
const password = `pw-${randomUUID()}`;
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "E2E Student", consent_version: CURRENT_CONSENT_VERSION } });
if (error || !data.user) throw error ?? new Error("createUser failed");

const { error: planError } = await admin.from("profiles").update({ plan_id: "internal" }).eq("id", data.user.id);
if (planError) throw planError;

// A dedicated disposable account. Never delete the shared E2E account.
const disposableEmail = `delete-${randomUUID()}@example.test`;
const disposablePassword = `pw-${randomUUID()}`;
const disposable = await admin.auth.admin.createUser({
  email: disposableEmail, password: disposablePassword, email_confirm: true,
  user_metadata: { full_name: "Disposable Student", consent_version: "2026-12-03" },
});
if (disposable.error || !disposable.data.user) throw new Error("Disposable account setup failed");

// Separate from the shared and deletion accounts so acceptance cannot depend on test order.
const consentEnv = [`E2E_LOCAL_URL=${url}`, `E2E_LOCAL_KEY=${publishableKey}`];
for (const kind of ["NULL", "OLD"]) {
  const address = `gate-${randomUUID()}@example.test`;
  const pass = `pw-${randomUUID()}`;
  const seeded = await admin.auth.admin.createUser({
    email: address, password: pass, email_confirm: true,
    user_metadata: { full_name: "Consent Student", consent_version: kind === "OLD" ? "2026-12-03" : null },
  });
  if (seeded.error || !seeded.data.user) throw new Error("Consent account setup failed");
  consentEnv.push(`E2E_${kind}_EMAIL=${address}`, `E2E_${kind}_PASSWORD=${pass}`);
}

writeFileSync(
  path.join(web, ".env.local"),
  [
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
    "NEXT_PUBLIC_SITE_URL=http://localhost:3100",
    "NEXT_PUBLIC_SHOW_SOCIAL_PROOF=false",
    `SUPABASE_SECRET_KEY=${secretKey}`,
    "AI_GLOBAL_DAILY_CAP=200",
    "",
  ].join("\n"),
);
writeFileSync(path.join(web, ".env.test.local"), `E2E_EMAIL=${email}\nE2E_PASSWORD=${password}\nE2E_DELETE_EMAIL=${disposableEmail}\nE2E_DELETE_PASSWORD=${disposablePassword}\n${consentEnv.join("\n")}\n`);
console.log("e2e user created on the local stack (internal plan); wrote apps/web/.env.local and .env.test.local");
