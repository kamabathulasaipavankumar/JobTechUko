# Page override: Landing (`/`)

Overrides `MASTER.md` for the public landing page (`app/(marketing)/page.tsx`; sections in `components/landing/`).

## Rendering
- **Fully static (○).** No session read anywhere under `(marketing)`; `MarketingHeader` shows **Log in** (ghost) and **Get started** (primary).
- **Footer:** `SiteFooter` links to Privacy, Terms, Refund policy and Contact. Contact, Privacy and Terms use the same `SupportEmail` link. Privacy and Terms are interim notices. Refund policy remains a placeholder.

## Section order
1. **Hero:**
   - static copy (h1 with a `HeadlineUnderline` on the key phrase, subheading, 3 check points) and a `HeroToolCard` with a `FloatingGlow` behind it
   - the hero copy is never animated in (LCP); only the underline draws (400ms)
2. **Hero tool card**
   - Show a stacked goal selector using native radios. Collect resume content and job descriptions after authentication.
   - Carry the validated intent through signup, login and the signed-in dashboard redirect. Preserve support for existing links with a source choice.
   - Below lg, retain the header wordmark and omit the second logo. Below sm, hide the three check points to keep the primary action in view.
3. **Before / after:** `ComparisonSlider` showing `weakSampleResume` against `sampleResume`, with a "Preview templates" switcher (Classic / Modern / Compact). The slider renders the **real** templates from `@jobtechuko/templates` (`ResumeTemplate` with `templateId`, inside `ScaledPage`, cropped with a paper-colored fade), so it always shows exactly what users get in the editor and the PDF. Never add landing-only template variants. The badges sit in a top strip so they never cover content, and a range input provides keyboard control.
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
