# Page override: Landing (`/`)

Overrides `MASTER.md` for the public landing page (`app/(marketing)/page.tsx`; sections in `components/landing/`).

## Rendering
- **Fully static (○).** No session read anywhere under `(marketing)`; `MarketingHeader` shows **Log in** (ghost) and **Get started** (primary).
- **Footer:** `SiteFooter` links to Privacy, Terms, Refund policy and Contact. Contact, Privacy and Terms use the same `SupportEmail` link. Privacy and Terms are interim notices. Refund policy remains a placeholder.

## Section order
1. **Hero:**
   - static copy (h1 with a `HeadlineUnderline` on the key phrase, subheading, 3 check points) and a `HeroToolCard` with a `FloatingGlow` behind it
   - the hero copy is never animated in (LCP); only the underline draws (400ms)
   - **demo video** (`demo-video.tsx`): always shown; its files `public/landing/demo.webm`, `demo.mp4` and `demo-poster.webp` are committed, and a unit test fails if one is missing (never check the filesystem at request time: on Vercel `public/` isn't in the server function). Muted, looped, inline, `preload="none"`, a fixed 16:10 box; plays while half in view, pauses off-screen, never starts by itself with reduced motion; Play / Pause always available; the poster is set after the load event so the headline stays the LCP. Recorded by CI (`e2e/demo-video.video.spec.ts`, job `demo-video`, branch refresh-landing only) and encoded by `scripts/encode-demo-video.sh`.
2. **Hero tool card**
   - Show a stacked goal selector using native radios. Collect resume content and job descriptions after authentication.
   - Carry the validated intent through signup, login and the signed-in dashboard redirect. Preserve support for existing links with a source choice.
   - Below lg, retain the header wordmark and omit the second logo. Below sm, hide the three check points to keep the primary action in view.
3. **Before / after** (in place of the old full-width editor screenshot): main's whole-resume slider with "Fresher" / "Switching jobs" tabs above it (`example-tabs.tsx`: WAI-ARIA tabs, arrows / Home / End, one panel visible, panels share one grid cell so switching never moves the page; without scripts both show). Each tab is a `ComparisonSlider` (vertical divider, round handle, Before / After pills, drag anywhere with `touch-action: pan-y`, a native range input for keyboard and screen readers; plain state + a 150ms CSS transition, no motion runtime) over the **real** templates (`ResumeTemplate` in `ScaledPage`, cropped at 820px with a paper-coloured fade), with the Classic / Modern / Compact switcher below. The templates render on the server (`before-after.tsx`) for each example, side and template; the client only picks one, so the page ships no template code. Data in `examples.ts`: Ananya (`sampleResume` and an honest "before") and Arjun Rao (an anonymised real resume used at its owner's request: no real name, employers, products, college, links or dates). In every section "before" states the same facts as "after", written poorly; "after" adds nothing (unit-tested). Never use `weakSampleResume` here: it's a scoring fixture whose facts differ on purpose.
4. **Who it's for:** 3 numbered cards (staggered, hover lift).
5. **How it works:** 3 icon steps revealed in sequence (120ms stagger).
6. **Features:** a 2×2 grid of available features including job matching and PDF export.
7. **Social proof:** `SocialProof` renders **only** when `NEXT_PUBLIC_SHOW_SOCIAL_PROOF="true"` and `lib/marketing/social-proof.ts` has real data. Never ship placeholder numbers or reviews. The marquee has a Pause button and pauses on hover/focus; under reduced motion it's a static list.
8. **Final CTA:** a full-width `from-brand-from to-brand-to` banner with a secondary button.

## Motion budget
- **Allowed:** `Reveal` (320ms), `StaggerList` (40ms, or 120ms for steps), `HoverLift`, `MotionLink` (1.02 / 0.97), the slider spring and the underline draw. All ≤ 400ms.
- **The one ambient loop** is the hero glow (6s). It's decorative, transform-only, and static under reduced motion.

## Mobile (375px)
- Check for horizontal overflow and verify tap targets of at least 44px.
- The hero card stacks below the copy, and intent options stack vertically.
- Grids use `grid-cols-[minmax(0,1fr)]` to constrain the hero card.
- **Screenshot testing:** headless Chrome lays out at a minimum width of about 500px, so a plain `--window-size=375,…` doesn't produce a real 375px layout. Use DevTools-Protocol device emulation instead.
