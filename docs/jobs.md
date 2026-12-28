=== REQUIREMENTS (owner) ===
Goal: one place where an Indian student/fresher finds jobs, tailors for
them with our existing tools, and tracks every application — without us
scraping job sites or applying on their behalf.

Principles: honest (no fake numbers, match % is skill overlap, never
"chance of getting hired"); student chooses every action; job text is
untrusted input (same handling as tailoring JDs); no AI per job listing
(AI only when the student clicks Tailor/Email/Cover letter, using the
existing allowance); consent gate + requireCurrentConsent on all writes;
RLS owner-only; free for students.

J1 — Tracker (ships first, no external API):
- Job record: company, role, location, work mode, link (http/https only),
  source (LinkedIn, Naukri, Indeed, HiringCafe, company site, other),
  optional pasted job description (size cap = tailoring JD cap), status
  (Saved, Applied, Interview, Offer, Rejected, Withdrawn) with a timestamp
  per change, applied date, private notes, optional follow-up date
  (display only, no emails/notifications).
- Linked tailored copy (optional); shows whether that copy has an
  application email / cover letter.
- "Add job": paste a link + role + company (+ optional JD). "Tailor to this
  job" opens existing tailoring prefilled with the JD and links the new
  copy. On a tailored copy: "Mark as applied" creates/updates its job.
- List view with status filter, counts and search; works at 375px.
  Deleting a job never deletes the resume copy. Per-user cap (propose a
  number). Account deletion removes jobs.
- New table(s) → full migration review process. Privacy page wording
  draft for owner approval.

J2 — Job feed ("Matches"):
- Provider abstraction with a FAKE provider for tests/CI (like fake AI).
  Candidates to compare: Adzuna, Careerjet, Jooble, JSearch, and public
  ATS boards (Greenhouse, Lever, Ashby, SmartRecruiters, Workable). For
  each: India coverage, freshness, full description vs snippet, free-tier
  limits/cost, terms on caching/display/attribution, sign-up needs. Owner
  chooses; key is server-only in Vercel.
- Search by role(s) + location; filters: posted, work mode, level —
  DEFAULT fresher/entry/intern. De-duplicate across sources. Short-lived
  shared cache (no user data); per-user rate limit. Never send resume data
  to a provider.
- Card: role, company, location, mode, posted, source attribution,
  "Skills match N%" with "6 of 10 skills found" explanation (deterministic,
  from resume skills vs posting text, no AI), Save, Tailor, Apply (opens
  the original posting in a new tab; on return ask "Did you apply?" →
  Applied). Snippet-only postings: "Open the posting and paste the full
  description to tailor".

J3 — Share to JobTechUko (Android):
- Installable web app with a Share target: sharing a job link/text from
  Naukri/LinkedIn/any app opens "Add job" prefilled (login keeps intent).
  iPhone: paste link instead (state the limitation).

J4 — Chrome extension "Save this job" (owner decides after J1–J3):
- Runs only when clicked (activeTab); reads title/company/link/visible
  description of that page; generic schema.org JobPosting reader first,
  site-specific readers only if needed. Links to the account via a
  short-lived token; never reads job-site cookies or account data; no
  background reading; no auto-apply. Web Store listing + privacy text.

Non-goals: auto-apply, scraping, reading the student's job-site accounts
or applications, Gmail/email parsing, email/push reminders.
Testing: unit + db tests (RLS, caps, cascade), e2e with the fake
provider; no real provider calls in CI.

## BA review

**Status — J1 complete behind JOBS_ENABLED.** The private tracker ships independently. Defer provider selection until an India pilot and permission review. No provider account, production data or live API is needed for J1.

**Rollout and rollback.** Set `JOBS_ENABLED=true` as a Config variable in Vercel Production and redeploy. Check Jobs on desktop and phone with a test account. Roll back with `JOBS_ENABLED=false` and redeploy. This hides the routes and controls without deleting records. The privacy text stays visible. Local development defaults on unless explicitly disabled. Playwright enables the flag for the CI stack.

**Handoff.** The tracker passes only an owned ID via `?tracked=` to Tailoring. Short descriptions and likely truncated excerpts need full text. No matching starts on navigation. Tracker tailoring restores unsaved work on same-tab reload using sessionStorage scoped to the user, base resume and a SHA-256 fingerprint of the saved description, role and company. Identical inputs share progress. No tracker ID is stored. Saving clears that session. Logout clears tailoring sessions and switching accounts removes the previous account’s sessions. After save, a failed link or replacement opens the saved copy in Tailoring for retry or confirmation. Mark as applied records the date in India and preserves Interview and Offer. When role or company is absent the student supplies it. Draft indicators use only version fields.

**Deleted copies.** Deleting a copy simply unlinks it. The job and status history stay intact. Every unlinked row shows “No resume linked” and “Tailor to this job”.

### 1. Fit with the existing product

| Area | Evidence in main | Recommendation |
| --- | --- | --- |
| Saved jobs | `docs/requirements.md:55,298` proposes a board on `jobs.status`. `supabase/migrations/20261210095452_jobs_and_tailored_resumes.sql:44–60,90–106` requires a 300–15,000 character JD and unique per-owner description hash, with a 200-job cap. | Supersede that board design with the owner's list. Give each application an independent tracker ID. A match alone must never appear as Saved. Two vacancies can have identical text. Leave existing matches and their limits alone. |
| Tailoring | `packages/shared/src/tailoring/job.ts:14–35`, `apps/web/lib/tailoring/run.ts:90–127`, `apps/web/lib/tailor-href.ts:9`. Existing `?job=` loads a matched JD and matching can reuse or rename a hash hit. | Choose a base resume, then pass only an owner-checked tracker UUID in a distinct `?tracked=` parameter. Prefill title, company and JD from the tracker. Allow 1–299 characters for private storage, require 300–15,000 before matching. Never auto-run. Warn on conflicting company/title for a reused JD and prevent silent relabelling of earlier copies. |
| Copies and drafts | `apps/web/app/(app)/resume/[id]/tailor/actions.ts:91–106` inserts a copy with `job_id`. `apps/web/lib/tailoring/context.ts:149–163` loads drafts from the resume. | Link the saved copy ID only after success. If linking fails, keep the copy, offer Retry link and never rerun AI. Show only two presence flags from an owner-scoped projection. Keep draft text and contact details out of tracker payloads. |
| Deletion | The jobs migration at lines 113–114 and 167–185 uses SET NULL and counts resumes by job linkage. `apps/web/app/(app)/delete-account.ts:22` hard-deletes the auth user. | Delete tracker history with its record. Never delete the underlying tailoring job, alter resume classification or cascade into drafts. A deleted copy clears its tracker link. Account deletion cascades through user ownership. |
| Navigation | `apps/web/app/(app)/dashboard/overview.tsx:366` has the placeholder. `apps/web/components/layout/app-header.tsx:17` has no Jobs destination. | Replace the tile with Tracker and real counts. Add Jobs to desktop navigation and the phone menu. Keep resume search scoped to resumes. Make Tracker the default at `/jobs`, introducing Matches only when enabled. |
| Access | `apps/web/app/(app)/dashboard/page.tsx:36` and `apps/web/lib/consent.ts` apply server gates. | Check the gate in the page loader before reading and in the app layout. Run the existing action or route consent check before every mutation, including status and linking. Derive owner from the verified session, enforce same origin, refresh on consent expiry and keep AI reservation checks. |

### 2. Student workflow and failure cases

1. **Save.** An empty tracker explains what Save does. Open Add job in the shared AppDialog. Require role and company. Recommend a link for online applications but allow missing links for campus placements and existing copies. Derive source only from a recognised hostname and let the user correct it. Never fetch or unfurl a pasted URL. Show a JD counter, optional fields and one Save action. Keep input on failure.
2. **Find and update.** Search company, role and location. Show counts across the search results before applying the status filter. Sort by last change then ID. At 375px use stacked rows, wrapping labels, a status select, 44px actions and a More menu. Separate “No saved jobs” from “No results”. Make overdue follow-ups visible in the list only.
3. **Tailor.** If no base exists, offer create/import and preserve the destination. If the JD is missing, short or a snippet, request full text. Reuse the explicit matching and tailoring steps, showing cost before metered actions. Saving the copy offers email, cover letter and Mark as applied. Changing a tracked JD never rewrites prior documents. Confirm replacement of a linked copy.
4. **Track.** Allow skipped stages, corrections and reopening. Record the initial state and each actual change using server time. Applied defaults to today in Asia/Kolkata, editable for backfill. Preserve it on later stages. Ask for confirmation before resetting it. Keep dates separate from event timestamps. A repeated click has no effect. Use a revision check for concurrent edits and show Reload on conflict.
5. **Apply externally.** Open a validated source link with opener isolation and no referrer. Set a short-lived tab-local pending ID only. On return ask once, with Yes, No and Later. Only Yes creates or updates Applied. Never downgrade Interview or Offer, infer success from a tab closing, or lose the original link if saving fails.

**Duplicates and abuse.** Use a stable per-submission UUID for retries. Prefer source plus posting ID, then a canonical link, then a soft company/role/location warning. Remove known tracking parameters only when allowed. Preserve requisition IDs and required provider redirects. Offer Open existing or Save separately for a repost. Validate absolute HTTP(S) URLs with a URL parser, reject credentials, controls, local/private destinations and invalid hosts, show the destination host and warn before plain HTTP. Never embed third-party HTML. Treat even structured data as untrusted. Reject oversize bodies before parsing, render plain text and never log notes, links or JDs. The 500-record cap bounds tracker size per user. J1 has no rate-limit storage. Consider a per-user write rate limit only if abuse is observed.

### 3. J1 database design

Approved cap **500 current tracker records per owner**, across all statuses. At the cap allow updates, export of existing resume documents and deletion. No automatic pruning. Keep the separate 200 matched-JD limit visible when tailoring. One tracker row can have one current copy. One copy can link to one row. Manual duplicates without a copy remain possible.

**Concurrency.** Migration `20261223105616_resume_limit_lock.sql` fixed the resume-limit race. The tracker guard uses the same per-owner transaction advisory lock before counting, with a separate `tracker:` key prefix so tracker inserts do not contend with resume creates.

**Review sketch only.** This SQL is not a migration. The copy supplies its own tailoring-job reference. Avoid a second mutable FK to the match. The link guard mirrors the existing owner check because an FK alone does not verify ownership.

```sql
create table public.tracked_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company text not null check (char_length(btrim(company)) between 1 and 150),
  role text not null check (char_length(btrim(role)) between 1 and 200),
  location text check (char_length(location) <= 150),
  work_mode text check (work_mode in ('onsite','hybrid','remote')),
  url text check (char_length(url) <= 2048 and url ~* '^https?://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$'),
  source text not null default 'other'
    check (source in ('linkedin','naukri','indeed','hiringcafe','company','other')),
  description text check (char_length(description) between 1 and 15000),
  notes text check (char_length(notes) <= 4000),
  status text not null default 'saved'
    check (status in ('saved','applied','interview','offer','rejected','withdrawn')),
  applied_on date,
  follow_up_on date,
  copy_id uuid unique references public.resumes(id) on delete set null,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'applied' or applied_on is not null)
);
create index tracked_owner_recent on public.tracked_jobs(user_id,updated_at desc,id);
create index tracked_owner_status on public.tracked_jobs(user_id,status,updated_at desc,id);

create table public.tracked_job_events (
  tracked_id uuid not null references public.tracked_jobs(id) on delete cascade,
  revision bigint not null,
  status text not null check (status in ('saved','applied','interview','offer','rejected','withdrawn')),
  changed_at timestamptz not null default clock_timestamp(),
  primary key (tracked_id, revision)
);

alter table public.tracked_jobs enable row level security;
alter table public.tracked_job_events enable row level security;
revoke all on public.tracked_jobs, public.tracked_job_events from public, anon, authenticated;
grant select, delete on public.tracked_jobs to authenticated;
grant insert (id, company, role, location, work_mode, url, source, description,
              notes, status, applied_on, follow_up_on, copy_id)
  on public.tracked_jobs to authenticated;
grant update (company, role, location, work_mode, url, source, description,
              notes, status, applied_on, follow_up_on, copy_id)
  on public.tracked_jobs to authenticated;
grant select on public.tracked_job_events to authenticated;
create policy tracked_read on public.tracked_jobs for select to authenticated
  using (user_id = (select auth.uid()));
create policy tracked_insert on public.tracked_jobs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy tracked_update on public.tracked_jobs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy tracked_delete on public.tracked_jobs for delete to authenticated
  using (user_id = (select auth.uid()));
create policy event_owner on public.tracked_job_events for select to authenticated
  using (exists (select 1 from public.tracked_jobs t
                 where t.id = tracked_id and t.user_id = (select auth.uid())));

create function public.guard_tracked_job() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('tracker:' || new.user_id::text, 0));
    if (select count(*) from public.tracked_jobs where user_id = new.user_id) >= 500 then
      raise exception 'Tracker limit reached' using errcode = '23514';
    end if;
  else
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  end if;
  if new.copy_id is not null and not exists (
    select 1 from public.resumes r where r.id = new.copy_id
      and r.user_id = new.user_id and r.tailoring is not null
  ) then
    raise exception 'Tailored copy unavailable' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger tracked_guard before insert or update on public.tracked_jobs
  for each row execute function public.guard_tracked_job();

create function public.record_tracked_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.tracked_job_events(tracked_id,revision,status)
      values(new.id,new.revision,new.status);
  end if;
  return new;
end;
$$;
revoke execute on function public.record_tracked_status() from public, anon, authenticated;
create trigger tracked_history after insert or update on public.tracked_jobs
  for each row execute function public.record_tracked_status();
```

**Ownership and consent.** `public.resumes` checks ownership for SELECT, INSERT, UPDATE and DELETE without a consent predicate (`20261130102524_profiles_and_resumes.sql:83–102`). The tracker mirrors those policies. RLS alone permits an owner with outdated consent to write directly. Every tracker write action must call `requireCurrentConsent()` through `actionConsent()` before any side effect (`apps/web/lib/consent.ts:26–35`). Consent version changes require no tracker policy migration. Keep the existing AI reservation check.

Review column grants against the actual Supabase client. Keep the history writer narrowly privileged and give clients no event mutations. Validate URLs again on every external open. Use a conditional update by owner, ID and expected revision. Handle a copy uniqueness race by reloading its tracker record. Search the bounded list without indexing notes. Resolve blank optional values to null.

**Migration gate.** One new migration, frozen history, full SQL and a dry run listing only that migration for owner review. Test on disposable local CI, owner applies remotely, regenerate types, then merge dependent code. Roll back the feature via navigation and write controls first, preserving user records.

**Approved privacy wording.** “Jobs you save. We store the job details you enter or save, including any description, private notes, status history, dates and link to a tailored resume. We use these to show your tracker and to open a job in tailoring when you choose. Your notes stay out of AI requests. Deleting a tracker entry removes its tracker details and history. A job description already saved for tailoring, your resumes and their drafts remain separate. Deleting your account removes your tracker records.” Review provider disclosures separately before J2.

### 4. J2 provider comparison

Public documentation reviewed 23 December 2026. No API calls or accounts used. **UV** means not verified. Availability of an India website does not establish API rights, inventory volume or fresher coverage. A timestamp describes the listing, not an update guarantee. For every row, treat cache duration, signed-in display, attribution, permanent saving, derived scores and AI reuse as unverified unless explicitly stated. A documented endpoint alone grants no assumed redistribution rights.

| Provider and primary sources | India and freshness | Description | Access, free limits and cost | Display, attribution and reuse |
| --- | --- | --- | --- | --- |
| Adzuna [search](https://developer.adzuna.com/docs/search) · [terms](https://developer.adzuna.com/docs/terms_of_service) | India API UV. Created date, update lag UV. | Search snippet | Register for app ID/key. Limits in account. Commercial price UV. | Login-gated listings and full descriptions require commercial licensing. Follow linked Adzuna branding and destination rules. Do not pilot behind login without terms. |
| Careerjet [publisher API](https://www.careerjet.com/partners/api/) · [terms](https://www.careerjet.com/partners/register/as-publisher/terms-and-conditions) · [markets](https://www.careerjet.com/recruiter/hire-abroad) | India market listed, API locale and volume UV. Date sort. | Excerpt | Free publisher account, site-specific key and declared IPs. Numeric quota and paid pricing UV. | Referral purpose. Independent job database prohibited under free terms. Requires visitor IP and user agent. Conflicts with shared query caching and privacy expectations. |
| Jooble [API](https://help.jooble.org/en/support/solutions/articles/60001448238-rest-api-documentation) · [India listings](https://in.jooble.org/jobs-fresher-graduate/India) | India site verified, API access for India UV. Updated timestamp only. | Snippet | Request country key. Free 100 requests/day/key for one country, resets midnight UTC. Paid UV. | Returned posting link. Confirm branding, caching, saving and final destination. Redact key-bearing request paths. |
| JSearch [direct pricing and examples](https://www.openwebninja.com/api/jsearch) · [API](https://www.openwebninja.com/api/jsearch/docs) · [reuse](https://www.openwebninja.com/help/resale) | Country search, India quality UV. Posted time, marketed as real time, latency UV. | Description field, completeness varies | OpenWeb Ninja account/key. Direct free 200 requests/month hard cap. Pro USD 25/month for 10,000 then USD 0.003/request. | Broader-product reuse allowed subject to restrictions on substitutes. Confirm upstream permissions, original links, storage and AI input. |
| Greenhouse [Job Board API](https://docs.greenhouse.io/job-board.html) | Employer board only. India depends on employer. Updated time. | HTML via `content=true` | Public GET with board token, no application key needed for reads. Limits and cost UV. | Employer career site context. Preserve absolute URL. Aggregation rights UV. |
| Lever [Postings API](https://github.com/lever/postings-api) | Employer site only. India depends on employer. Published postings, original date UV. | Plain description plus lists and additional sections | Public GET by site name. Read quota and cost UV. | Link hosted posting. Confirm reuse separately from API code licence. |
| Ashby [Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api) | Employer board only. India depends on employer. Published time. | Plain text and HTML | Public board name endpoint. Quota and cost UV. | Exclude unlisted jobs even if returned. Link job URL. Third-party aggregation UV. |
| SmartRecruiters [Posting API](https://developers.smartrecruiters.com/docs/posting-api) · [objects](https://developers.smartrecruiters.com/docs/objects) | Employer-specific, India depends on employer. Release date. | Fetch detail for job ad sections | Company identifier. API key and OAuth documented. Anonymous access, quota and price UV. | Customer careers use documented. Obtain approval for multi-employer display and links. |
| Workable [careers endpoints](https://help.workable.com/hc/en-us/articles/115012771647-Using-the-Workable-API-to-create-a-careers-page) · [account API](https://workable.readme.io/reference/jobs) | Employer-specific, India depends on employer. Published vacancies. Account API has updated time, public date UV. | Public account endpoint with `details=true` | Employer subdomain for public list. Separate account API requires token with `r_jobs`. Quota and price UV. | Employer careers use documented. Confirm redistribution and canonical links. |

**Recommendation.** With owner approval, assess JSearch first for broad discovery and Jooble as a snippet-only alternative. Start with authorised employer boards if aggregator rights are unclear. Before a contract, run a manual, provider-approved sample across Bengaluru, Hyderabad, Pune, Chennai, Delhi NCR, a smaller city and remote India. Include internships, software, commerce and mechanical roles. Compare unique open junior roles, stale links, missing dates, full descriptions, duplicate rate, source accuracy and cost per useful result. Set a hard monthly ceiling. Neither free quota establishes launch capacity. Do not promise nationwide coverage.

**Feed acceptance criteria**

- One server adapter per approved provider plus deterministic fake fixtures. Normalise provider ID, requisition, source URL, title, company, location, work mode, level, posted/updated dates, text completeness and permissions. Keep unknowns explicit. Default to fresher, entry and intern. Offer “Include unspecified level” separately. Do not show an update as a posting date.
- Send only structured role, location and filters. Never send resume, account ID, skill list, notes or tracked JD. Reject free-form personal details in queries. Keep keys in server-only Vercel variables. Default to no caching until licensed, then at most five minutes or the stricter provider limit. Cache only public results keyed by approved filter values. Never cache personalised ranking or tracker flags there.
- Start with 10 searches per minute per account, coalesce identical queries, cap pagination, enforce a provider-wide daily/monthly budget and respect retry headers. On timeout, quota or revocation, explain partial results, keep Tracker available and offer Add job. No stale results beyond permitted TTL. Remove withdrawn postings from discovery without erasing the user's private application history.
- De-duplicate by provider ID, employer requisition or permitted canonical URL. Keep ambiguous reposts separate. Preserve source attribution and required click paths. If a provider cannot support the required original-posting flow, exclude it until the owner approves an alternative.
- Use the selected resume's explicit skills, existing deterministic skill classification, aliases and token boundaries. Count distinct posting skills once, collapse alternatives, exclude duties, titles, domains and years. Display rounded overlap and matched/missing lists. With zero recognised skills, no selected resume or partial text show “Not enough information” and explain why. Never substitute the weighted tailoring score. A genuine zero matches is valid with a nonzero denominator.
- No model call on discovery, save or opening Tailoring. Only use complete licensed text in a metered step. For snippets or restricted data, direct students to the posting to supply their own permitted text. No silent fetching. Do not retain provider text or pass it to AI without rights.

### 5. Delivery and tests

| Order | Estimated PRs | Deliverable and acceptance |
| --- | ---: | --- |
| J1a | 1 | Migration and DB tests only. Cover anonymous access, owner access, cross-owner denial, forged links, invalid sizes, concurrent 500th insert, updates at cap, immutable history, copy deletion and account cascade. |
| J1b | 2 | Validated actions, then private list, counts, search, Add, edit, status timeline and delete. Test missing and outdated consent before writes, duplicate submissions, concurrent tabs, notes isolation, date corrections, keyboard and 375px. |
| J1c | 2 | Tailoring handoff and copy linking, then Mark as applied, dashboard, navigation and approved privacy copy. Fake-AI e2e covers retries, no extra charge, both deletion directions and detached drafts. Release J1 here. |
| J2 | 3–4 | Fake adapter and search, deterministic overlap and dedupe, Save/Tailor/Apply return flow, then approved live adapter behind a server flag. Fixture tests for bad markup, injection, snippets, missing fields, stale postings, outages, quota and cache isolation. CI denies live provider access. |
| J3 | 2 | Installable manifest and share receiver, then login/consent handoff, device checks and paste fallback. Test cancelled shares, expired state and account switching. |
| J4 | 2–3 optional | Owner go/no-go. Permission and parsing prototype, secure handoff, then store listing, disclosures and review. Use synthetic page fixtures. |

Estimates exclude commercial approval, provider onboarding and store review. J1 needs five PRs. Review any later server storage or rate-limit migrations separately.

**J3.** Use a [manifest share target](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target) with a bounded POST and a review screen. Support URLs embedded in shared text. Keep pre-login drafts short-lived and local to the receiving browser. Pass only a safe internal destination through email/Google login. Clear the draft on cancel, expiry or account change. Require confirmation after login and consent. Never put shared text in query strings or logs. Test installed Android Chrome on-device. Offer paste on iPhone and unsupported browsers.

**J4.** Use [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and scripting only on the user's click. Read only allowlisted job fields from the current posting and check structured text against visible content. Skip hidden, private and unsupported pages. No cookies, session access, broad host access or background extraction. Exchange a single-use, short-lived, audience-bound handoff token for a review screen. Require authenticated confirmation before saving. Review each site's rules and Chrome Web Store disclosures first. If permission is unclear, share the link only.

### 6. Owner decisions

All seven defaults are accepted. The owner approved the privacy wording for J1c.

| Question | Accepted default |
| --- | --- |
| Should all past matches appear automatically? | No. Start empty and offer explicit Add from a tailored copy. Never infer an application. |
| Are link and JD mandatory? | Require company and role. Allow offline campus jobs without links. Block tailoring until the full JD meets validation. |
| How many records and linked copies? | 500 active or closed records combined, one selected copy per record. A reapplication gets a new record. Confirm relinking. |
| What counts as Applied? | Explicit student confirmation only. Allow backdating, preserve history and allow corrections. |
| Which resume drives Matches? | Ask once for a base resume, show its name and allow switching. Browsing without one remains possible. |
| Which feed and budget? | Owner approves a provider, data rights, sample quality and spend cap before any live integration. Keep Matches hidden until then. |
| Can Jobs ship independently? | Yes. Review migration SQL and dry run in J1a. Publish the approved wording in J1c. Defer J4 until J1–J3 usage and site permissions justify it. |

### J3 Android verification checklist

Use an Android phone with Chrome and an HTTPS deployment with `JOBS_ENABLED=true`. The manifest registers a POST target. There is no service worker or offline cache. The receiver accepts up to 16 KiB, keeps only the validated link and optional role suggestion in a ten-minute HttpOnly cookie, and never fetches the posting. Only **Save job** writes to the tracker.

1. Open JobTechUko in Chrome, install the app from the browser menu and launch it. Check the icon, standalone window and dashboard after login.
2. Share a posting separately from the Naukri app, LinkedIn app and Chrome. Choose JobTechUko in the Android share sheet. Check the host, editable link and suggested role if supplied. Company must start empty. Confirm no job appears before saving.
3. Enter a company and save. Confirm exactly one job appears and reloading does not reopen the dialog.
4. Log out and share again. Log in within ten minutes, accept consent if prompted and verify the Add job dialog opens. Cancel and reload. Check that no job was added and the draft is gone.
5. Repeat after waiting ten minutes or switching accounts. The old draft must not appear. If an app shares no usable link, or on iPhone, paste the link into Add job instead.
