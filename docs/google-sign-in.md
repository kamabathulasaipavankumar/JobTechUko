# Google sign-in · F1 release plan

**Status — Shipped. GOOGLE_AUTH_ENABLED=true in Vercel Production.**

Google Cloud is published with basic scopes and the hosted Supabase Google provider is enabled. Keep Google off in local `supabase/config.jsonc`. Never run `supabase config push`. No migration was needed.

## Live verification (2026-12-21)

The owner verified the following in production.

- Signing in with Google linked an existing email account to one user with both `email` and `google` providers. Both sign-in methods worked.
- A new Google user saw only the consent gate. The user chose **Log out**, signed in again and chose **I agree**. The single profile row recorded consent version `2026-12-14`.
- The delete-account confirmation explained that deleting the app account leaves the Google account unaffected. The throwaway app account was deleted.
- Cancellation at Google worked. On a phone, signing in preserved the dashboard intent.

The confirmed Google identity fields were `iss`, `sub`/`provider_id`, `name`/`full_name`, `email`, `email_verified`, `picture`/`avatar_url` and `phone_verified`. They match the published privacy wording in section 6.

## Release phases

1. **Consent hardening.** Ship and test the server gate for existing accounts first. Include no Google code.
2. **Google sign-in.** Gate the button, start action, Google callback handling and error mapping behind server-only `GOOGLE_AUTH_ENABLED` (default off). Existing email callbacks stay available.
3. **Release.** Publish the privacy text only after owner approval. Add the forgot-password hint and delete-account copy and update the docs status. The owner enables the flag in Vercel Production, deploys and runs the live checklist below.

Require both an explicit flag and either Vercel Production on the canonical host or local development/testing on localhost. Always hide the button and reject Google starts and returns on Vercel previews, even with the flag set. Preview URLs are absent from the Supabase redirect allowlist, so Supabase would fall back to the production Site URL. Test all combinations.

[Site configuration](../apps/web/lib/env.ts#L6) validates `NEXT_PUBLIC_SITE_URL` as a URL. Both the local web environment and its example set it to `http://localhost:3000`.

## Rollout and rollback

Keep `GOOGLE_AUTH_ENABLED` unset or `false` by default. Never set it for Preview.
Choose **Config** for this flag in Vercel so its value can be checked. **Secret** hides the value. Redeploy after any environment variable change.
For the live check, the owner sets `GOOGLE_AUTH_ENABLED=true` in Vercel Production only,
redeploys and runs section 7 immediately. This makes the option visible to all production users.
Leave it enabled only if the checklist passes. To roll back, remove the variable or set it to
`false` in Production and redeploy. Verify the button and conditional hints disappear,
email login still works and the public privacy section remains visible.

## 1. Entry points and return destination

Put the same full-width **Continue with Google** button above the email form on both `/login` and `/signup`, followed by “or continue with email”. Use an inline Google “G” SVG without external scripts, remote images or new dependencies. Follow the [Google branding guidelines](https://developers.google.com/identity/branding-guidelines), visible keyboard focus and a 44 px minimum target. Keep the button outside the email form so required fields and the signup checkbox apply only to email signup. Explain that first-time users review Terms and Privacy after Google sign-in. Use a same-tab redirect, disable duplicate starts and restore the button on failure or browser Back.

1. Use a shared destination resolver on both screens and their cross-links. Prefer a valid internal `next` from a protected page. Otherwise use `parseLandingChoice` and `landingChoiceQuery` to reconstruct the dashboard intent and source, then default to `/dashboard`. Follow `apps/web/app/(auth)/actions.ts` and `apps/web/lib/redirect.ts`. For example, signup with `?intent=optimize&source=upload` returns to `/dashboard?intent=optimize&source=upload`.
2. Run `safeNextPath` and restrict destinations to actual app routes with validated identifiers and query values. Preserve valid editor view and section parameters. Drop unknown fields, nested redirects, auth/API routes, credentials, pasted content and arbitrary fragments. Keep the destination and originating screen in a short-lived, host-only HttpOnly SameSite=Lax cookie, Secure in production. Revalidate on return, consume once and clear on either outcome. Missing context falls back to the dashboard. Never send resume data to Google.
3. Start from a same-origin server action using the existing Supabase SSR cookie client and `signInWithOAuth` for Google. Use the configured canonical `NEXT_PUBLIC_SITE_URL` plus `/auth/callback` as the fixed redirect. Retain the SDK’s PKCE verifier and state handling. Request basic identity only (openid, email, profile). No offline access, Gmail or Drive permissions. Keep Google client credentials in hosted Supabase.
4. Google returns to the **Supabase** provider callback at `https://<project-ref>.supabase.co/auth/v1/callback`. Supabase returns to the **app** at `https://<app-host>/auth/callback`. Verify the first URI in Google Cloud and the second in Supabase’s redirect allowlist. Use exact production URLs. Preserve existing email confirmation and reset entries.
5. Reuse [the callback](../apps/web/app/auth/callback/route.ts). Exchange the one-time code once on the server, persist response cookies and redirect immediately to the clean destination. Preserve existing email PKCE and OTP handling, including validated email `next`. Keep recovery on its separate fragment flow. Use a Google-specific attempt cookie to distinguish failures and avoid applying a stale destination to email links.

References include [Supabase Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) and [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## 2. First login and consent

Reuse `on_auth_user_created` in `20261130102524_profiles_and_resumes.sql` and `handle_new_user` in `20261203062740_ai_plans_and_usage.sql`. The trigger inserts one profile keyed by Auth UUID, reads `new.raw_user_meta_data ->> 'full_name'` (line 471) from the name Supabase supplies for Google when available and leaves consent and its timestamp null when metadata lacks a version. Do not insert a second profile, overwrite an edited name or pass consent metadata on Google sign-in. Handle missing names with the existing neutral fallback. If the profile cannot be read, block access and offer Retry or Log out.

**Require explicit acceptance before access.** Google permission does not accept our Terms or Privacy Policy. The server gate in `apps/web/app/(app)/layout.tsx` and the page loaders check consent before rendering protected content. Keep acceptance, logout, account deletion, `/privacy` and `/terms` reachable without current consent.

- Use one `requireCurrentConsent()` helper only on endpoints and actions that create or change data, plus exports. Cover resume creation, upload, import, save, tailoring, application email, cover letter and all exports, including GET downloads. Check before side effects. Reads of the user's own data retain authentication and ownership checks without this helper.
- Compare null and older versions with `CURRENT_CONSENT_VERSION` (`2026-12-14`) using `needsConsent`. Render only the existing non-dismissible consent dialog on the requested route while consent is missing. Show links to both policies and explicit **I agree** and **Log out** choices plus a **Delete account** link opening the existing confirmation flow. Delay the tour, data loads and editor until accepted.
- Reuse `acceptConsent` and `record_consent` for the signed-in user. On failure keep the gate open with Retry. On success refresh and verify the stored version before displaying the same destination. A reload or later sign-in with current consent must skip the prompt. Preserve the existing AI `reserve_usage` version check and `consent_required` response.
- Keep the current version for planning. If the owner later approves a version bump, coordinate the shared constant, a new migration for the RPC predicate and database tests. Do not edit applied migrations.

## 3. Existing accounts

Rely on [Supabase automatic identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking) for the same verified email. A returning password user should see their existing dashboard, resumes, plan and consent under the same UUID. Both login methods should work. No account-selection or merge prompt is needed. Never merge by name, avatar, client-supplied email or Gmail alias rules. A different email may create a separate account.

Supabase can remove unconfirmed identities when linking. Do not promise continuity for an unverified address. On a conflict, offer the original sign-in method and support without exposing another account. If a verified match yields a different UUID, stop rollout and investigate before moving any data.

## 4. Failure handling

| Situation | User message and recovery |
|---|---|
| Cancel or access denied | “Google sign-in wasn’t completed. Try again or continue with email.” Land on login with the preserved destination. Browser Back must also leave email usable. |
| Disabled or unavailable provider | “Google sign-in is unavailable. Continue with email.” Hide the button when the app’s provider flag is off. A hosted failure that never returns cannot be rewritten by the app. |
| Missing, expired or reused code, wrong browser, failed exchange | “We couldn’t finish Google sign-in. Start again in this browser.” Offer a fresh attempt. |
| Network or session failure | “We couldn’t connect. Try again or continue with email.” Avoid redirect loops and preserve a valid existing session. |

Map errors to fixed internal categories. Keep only a validated retry destination. Never reflect upstream descriptions or URLs. Handle provider errors before exchange. On error land on login, where `history.replaceState` strips any URL fragment immediately, including fragment-only failures. Prevent signed-in redirects from swallowing errors or looping. Keep callback responses private and non-cacheable with no referrer.

Never forward the temporary code or place access, refresh or provider tokens in app URLs. Exclude callbacks from analytics. Our sign-in code must never log URLs, query strings, headers, cookies, email addresses or raw errors. Vercel request logs record the one-time `?code=`. This is an accepted exposure because the code is single-use and PKCE-bound.

## 5. Deletion and recovery

Keep the existing [Delete account action](../apps/web/app/(app)/delete-account.ts) for Google-only and linked users. The current action requires no password. Require typing `delete my account`, revalidate the session and expected UUID, hard-delete the Supabase user server-side, preserve cascades and sign out. Explain that this deletes the entire app account across linked methods. The Google account remains. A later Google sign-in can create an empty account requiring consent again.

Keep Forgot password’s generic response and cooldown for every address. Tell users who joined with Google they can continue with Google. A verified recovery link may let them set an app password for the same account through Supabase’s [password flow](https://supabase.com/docs/guides/auth/passwords). It cannot reset their Google password. Verify actual Google-only delivery on the hosted project before promising it. Never look up or disclose providers on the public form.

## 6. Approved privacy wording

Always visible on `/privacy`. The optional sign-in method adds no new data use, so the consent version remains `2026-12-14`. The live verification above records the confirmed fields.

> Signing in with Google. If you choose Continue with Google, Google sends us, through our sign-in provider Supabase, your email address, your Google account ID, your name and a link to your profile picture. We use these only to sign you in and to fill in your profile name. We don't show or download your profile picture, and we don't send these details to our AI provider. We ask Google only for basic sign-in information — never access to your Gmail, Google Drive or contacts. Deleting your JobTechUko account removes them from our sign-in records; your Google account is not affected.

## 7. Verification and release

**CI with Google disabled**

- Unit-test the destination resolver, callback URL and cookie lifecycle, all three landing intents, valid sources and editor links, malformed or external paths, missing state, provider denial, exchange errors, replay, cookie propagation and sanitized logs. Retain email confirmation, recovery and proxy regression coverage.
- In Playwright, enable the button only in an isolated test configuration. Intercept the outbound provider navigation and assert the redirect contract without contacting Google. Test disabled, retry, keyboard and mobile states. Mock exchange in route tests. Never add a production callback bypass.
- Seed disposable local Auth users with Google-shaped name metadata and missing, old or current consent. Use a test session to verify single profile creation, blocked direct navigation and writes, refusal, retry, one-time acceptance, reload, preserved intent and deletion. Simulated sessions cannot prove hosted identity linking.

**Reusable owner checklist for live releases**

- [ ] Verify both callback URLs, canonical site URL, basic scopes, enabled provider and the expected app branding. Use disposable accounts and synthetic resumes.
- [ ] Start from signup on desktop and login on a phone. Confirm Google returns to the correct dashboard action or protected editor link. Check cancel, deny, Back, retry and email fallback.
- [ ] With a fresh Google account, verify one Auth user and one profile. Verify the approved field list and profile name mapping. Log out from the consent dialog, return and accept. Check the version and timestamp, refresh, sign out and return without a second prompt.
- [ ] With a verified password account, record its UUID, resume count and usage. Sign in with the same Google email. Confirm the same UUID, two identities, unchanged profile and data, then verify password login still works.
- [ ] Test Google-only recovery and linked-account recovery. Delete a disposable Google-only app account and verify logout, data removal and continued access to Google.
- [ ] Check clean destination URLs and application logging without recording any codes or tokens. Disable the app entry point if linking, consent or redirects fail. Keep email authentication available.

## 8. Domain shown by Google

Google may display the project’s `supabase.co` host during authorization. Explain this near the button if needed. A branded website alone does not change the provider callback. When an owned domain is available, configure a [custom Supabase Auth domain](https://supabase.com/docs/guides/platform/custom-domains), register its callback with Google, verify branding and retest both sign-in methods before retiring the old callback.
