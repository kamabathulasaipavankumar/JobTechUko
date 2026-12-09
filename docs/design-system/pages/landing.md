# Page override: Landing (`/`)

Overrides `MASTER.md` for the public landing page (`app/(marketing)/page.tsx`; sections in `components/landing/`).

## Rendering
- **Fully static (○).** No session read anywhere under `(marketing)`; `MarketingHeader` shows **Log in** (ghost) and **Get started** (primary).
- **Footer:** `SiteFooter` links to Privacy, Terms, Refund policy and Contact. These are placeholder pages (`PlaceholderPage`, `noindex`) and must be replaced with real content before launch or taking payments.

## Section order
1. **Hero:**
   - static copy (h1 with a `HeadlineUnderline` on the key phrase, subheading, 3 check points) and a `HeroToolCard` with a `FloatingGlow` behind it
   - the hero copy is never animated in (LCP); only the underline draws (400ms)
2. **Hero tool card**, 3 numbered steps:
   - ① intent: a `SegmentedControl` (native radios)
   - ② for non-"build" intents, Upload file / Paste text, with a `FileDropZone` (PDF/DOCX ≤ 5 MB, validated in the browser) or a textarea
   - ③ job-description textarea with "Use sample" (our own sample text)
   - the CTA goes to `/signup?intent=…&source=…`, where `proxy.ts` forwards signed-in users to `/dashboard?…`
   - **Content is never uploaded, stored or put in URLs**; only the validated choice travels (`parseLandingChoice` in `@jobtechuko/shared`)
3. **Before / after:** `ComparisonSlider` showing `weakSampleResume` against `sampleResume`, with a "Preview templates" switcher (Classic / Modern / Compact). The slider renders the **real** templates from `@jobtechuko/templates` (`ResumeTemplate` with `templateId`, inside `ScaledPage`, cropped with a paper-colored fade), so it always shows exactly what users get in the editor and the PDF. Never add landing-only template variants. The badges sit in a top strip so they never cover content, and a range input provides keyboard control.
4. **Who it's for:** 3 numbered cards (staggered, hover lift).
5. **How it works:** 3 icon steps revealed in sequence (120ms stagger).
6. **Features:** a 2×2 grid; unbuilt features carry a "Coming soon" badge.
7. **Social proof:** `SocialProof` renders **only** when `NEXT_PUBLIC_SHOW_SOCIAL_PROOF="true"` and `lib/marketing/social-proof.ts` has real data. Never ship placeholder numbers or reviews. The marquee has a Pause button and pauses on hover/focus; under reduced motion it's a static list.
8. **Final CTA:** a full-width `from-brand-from to-brand-to` banner with a secondary button.

## Motion budget
- **Allowed:** `Reveal` (320ms), `StaggerList` (40ms, or 120ms for steps), `HoverLift`, `MotionLink` (1.02 / 0.97), the slider spring and the underline draw. All ≤ 400ms.
- **The one ambient loop** is the hero glow (6s). It's decorative, transform-only, and static under reduced motion.

## Mobile (375px)
- Verified: no horizontal scroll and every tap target ≥ 44px.
- The hero card stacks below the copy, and intent options stack vertically.
- Grids use `grid-cols-[minmax(0,1fr)]` so the textareas (`field-sizing: content`) can't widen the page.
- **Screenshot testing:** headless Chrome lays out at a minimum width of about 500px, so a plain `--window-size=375,…` doesn't produce a real 375px layout. Use DevTools-Protocol device emulation instead.
