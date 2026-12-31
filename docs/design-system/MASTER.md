# JobTechUko Design System (Master)

> **How to use:** when building a page, check `docs/design-system/pages/<page>.md` first; its rules override this file. Exact token values and contrast ratios are in [`tokens.md`](./tokens.md). The implementation lives in `apps/web/app/globals.css`, and the short rules are in CLAUDE.md under "Design rules".

**Product:** an AI resume builder for Indian final-year students and freshers. Web first; an Expo app comes later.
**Feel:** professional, trustworthy and modern, but **friendly rather than corporate**. Mobile-first. Light theme now; dark mode tokens ready.
**Origin:** generated with the `ui-ux-pro-max` skill on 2026-12-01 (`--design-system`, category "Resume / CV Builder", dials variance 3, motion 3, density 4), then reviewed:

| Generator output | Decision | Why |
|---|---|---|
| Style: Minimalism & Swiss | **Kept**, softened into "Friendly Minimal" | Clean and functional fits a resume tool. Softer corners, tinted shadows and a warm accent keep it from feeling corporate. |
| Palette: navy `#1E3A5F` + blue + green CTA | **Replaced** with the skill's "Job Board / Recruitment" palette, adapted | Navy reads as corporate. Professional blue + success green is the skill's career palette. All pairs were re-checked for WCAG AA. |
| Fonts: Baloo 2 + Comic Neue | **Rejected**, using **Plus Jakarta Sans** (skill's "Friendly SaaS") | The generator tagged that pair "kids / children's apps", which is wrong for job-seekers. A retry with a narrower typography search returned Plus Jakarta Sans as friendly, modern and professional. |
| Motion: GSAP scroll reveal | **Replaced** with the `motion` package (React) | The app is React/Next.js and uses Motion for micro-interactions. Same subtle intent: small offset, short duration, reduced motion respected. |
| Pattern: Product Demo + Features | **Kept** | The landing hero shows a live resume preview instead of a video. |

---

## 1. Style: Friendly Minimal

- **Keywords:** clean, spacious, functional, clear hierarchy, warm, encouraging.
- **One primary action per screen.** Secondary actions use `outline` or `ghost`.
- **Surfaces:** white cards on a very light slate page (`background`), 1px `border`, and a soft `shadow-sm`. Cards lift slightly on hover (`shadow-md`, −2px).
- **Corners:** `--radius` 12px. Cards use `rounded-xl` (about 17px), and buttons and inputs `rounded-lg` (12px) or smaller.
- **Warmth:** an amber **highlight** for credits and small celebratory touches, used sparingly, at most one per view.
- **Icons:** Lucide only (the project's shadcn icon library), stroke style, 16–20px; no emoji.
- **Imagery:** product UI (resume previews), not stock photos.

## 2. Color

Semantic tokens only; see `tokens.md` for light and dark values and contrast ratios.

| Token | Role |
|---|---|
| `primary` | Main CTA, links, focus ring. Professional blue `#0369A1`. |
| `accent` | Soft blue hover and selection surfaces. |
| `success` | Positive and "ATS-ready" states (always shown with an icon or text, never color alone). |
| `highlight` | Warm amber: the credits badge and friendly emphasis. |
| `destructive` | Delete and errors. |
| `muted` / `muted-foreground` | Secondary surfaces and text. |
| `border` (decorative) vs `input` (form-field borders, at least 3:1) | Separate on purpose. |

## 3. Typography

- **Font:** Plus Jakarta Sans (variable font, loaded with `next/font` as `--font-jakarta`), used for both `--font-sans` (body) and `--font-heading`.
- **Weights:** body 400, labels and buttons 500–600, headings 700.
- **Scale (px):** 14 · 16 (body) · 18 · 20 · 24 · 30 · 36. Mobile hero h1 is 30–36px; desktop goes up to 48px.
- **Line height:** body 1.6, headings 1.15–1.25. Headings use `text-wrap: balance`.
- **Minimum** body size on mobile is 16px (inputs too, so iOS doesn't zoom). Never go below 12px.
- **Line length:** 60–75 characters on desktop (`max-w-prose` for paragraphs).

## 4. Spacing and layout

Density 4/10 (standard), on a 4px/8px rhythm:

| Token | Value | Usage |
|---|---|---|
| `--space-xs` | 4px | tight gaps |
| `--space-sm` | 8px | icon gaps, minimum gap between touch targets |
| `--space-md` | 16px | standard padding, mobile gutter |
| `--space-lg` | 24px | card padding, desktop gutter |
| `--space-xl` | 32px | between groups |
| `--space-2xl` | 48px | between sections |
| `--space-3xl` | 64px | hero padding |

- **Container:** `PageContainer` with `max-w-6xl` (default), `max-w-3xl` (narrow) or `max-w-sm` (auth). Gutters are 16px on mobile and 24px from `sm` up.
- **Breakpoints:** mobile-first, then Tailwind `sm` 640, `md` 768, `lg` 1024 and `xl` 1280. Test at 375, 768, 1024 and 1440px.
- **No horizontal scrolling** on mobile. The sticky header reserves `scroll-padding-top`.

## 5. Elevation

| Token | Usage |
|---|---|
| `shadow-xs` | inputs, small controls |
| `shadow-sm` | cards at rest |
| `shadow-md` | card hover, menus and popovers |
| `shadow-lg` | dialogs |

Shadows are slate-tinted and low opacity, applied the same way everywhere, with no ad-hoc shadow values.

## 6. Motion

Use the `motion` package (`motion/react`) through `components/motion/*`, plus CSS for Base UI overlays.

- **Tokens:** fast 150ms, base 220ms, slow 320ms. Exits are about 65% of the enter time. Easing out is `cubic-bezier(0.22, 1, 0.36, 1)`; stagger is 40ms.
- **Allowed:** page fade-in (opacity + 8px rise), list and grid stagger on first appearance, card hover lift (−2px) and press (0.99 scale), and dialog fade + scale (0.97 to 1).
- **Animate transform and opacity only.** One or two animated elements per view. Never block input.
- **`prefers-reduced-motion`:** `MotionConfig reducedMotion="user"` plus a global CSS rule, so content appears immediately.
- **The hero headline is never hidden** behind a JavaScript-driven fade, which would slow its first paint (LCP).
- **CSS entrances (dashboard):** `animate-rise` (opacity + 8px rise, 320ms, stagger with an inline `animation-delay` of 40ms per item), `animate-ring` (a score ring fills once) and `animate-count` with `.count-up` (a number counts up once; the real number is in an `sr-only` span). Defined in `globals.css`; they run before hydration and the reduced-motion rule there drops their duration and delay. Use them for server-rendered lists, where a `motion` component would need client JS.

## 7. Components (shadcn base-nova + Base UI)

- **Buttons:** at least 44px tall on mobile (`h-11`) and 36px from `sm` up. Variants are `default` (primary, one per screen), `outline`, `ghost` and `destructive`. Show a loading label while pending, and disable the button.
- **Inputs:** a visible `<Label>`, 44px tall on mobile, 16px text, an `input`-token border, errors below the field linked with `aria-describedby`, and helper text for constraints. Password fields get a show/hide toggle.
- **Cards:** `bg-card`, `border`, `shadow-sm`, `rounded-xl`. A clickable title is a real `<Link>`; secondary actions go in a ⋯ menu (44px trigger).
- **Dialogs:** always titled and described. Destructive confirmations use `AlertDialog` with Cancel first. Focus is trapped, then returned to the trigger.
- **Toasts:** `sonner`, top-center, about 4s, `aria-live="polite"`, and they never steal focus. Use them for results of actions (renamed, duplicated, deleted, errors).
- **Empty states:** an icon, a title, one line of help and one primary action.
- **Loading:** `Skeleton` blocks shaped like the content, inside `<Suspense>`. No spinners for page loads.

## 8. Page pattern: landing ("Product Demo + Features")

Hero (headline, subline, primary CTA, secondary "Log in", and a live resume preview), then 3 features, then How it works (3 steps), then a closing CTA band, then the footer. See `pages/landing.md`.

## 9. Accessibility (WCAG 2.2 AA)

- Text contrast at least 4.5:1, and non-text UI (input borders, focus ring, icons that carry meaning) at least 3:1, in both themes.
- A visible 2px solid `ring`-colored focus indicator with a 2px offset, which is never removed. A "Skip to content" link comes first.
- Tab order follows the visual order. Menus support arrow keys, Enter and Esc.
- Touch targets are at least 44×44px on mobile, with at least 8px between them.
- One `h1` per page, with headings in order. Decorative icons get `aria-hidden`, and icon-only buttons get `aria-label`.
- Never use color alone to carry meaning; add an icon or text.

## 10. Anti-patterns (don't)

- Raw hex values or Tailwind palette classes (`bg-blue-600`, `text-zinc-500`) in components; use tokens.
- Emoji as icons, or mixing icon sets.
- Gray-on-gray low-contrast text, or placeholder-only labels.
- Layout-shifting hovers, animating width/height/top/left, or long blocking animations.
- More than one primary CTA per view; decorative clutter.
- Resume UX without a live preview, or weak signals that the resume is ATS-friendly (from the generator's product reasoning).

## 11. Pre-delivery checklist

- [ ] Tokens only (the hard-coded-color grep is clean)
- [ ] Contrast checked in light **and** dark for any new pair (recorded in `tokens.md`)
- [ ] 375px with no horizontal scrolling; tap targets at least 44px
- [ ] Keyboard: skip link, visible focus, logical order, Esc closes overlays
- [ ] Reduced motion: no movement, content visible immediately
- [ ] Loading skeletons in Suspense; empty and error states present
- [ ] `cursor-pointer` and a hover/press state on every clickable element

## 12. Brand

**Use the SVG files; never retype the name in a font.** The official logo files are in `apps/web/public/brand/`, and the app shows them with one component, **`BrandLogo`** (`apps/web/components/brand/brand-logo.tsx`); never build a logo by hand. `docs/brand/wordmark-light.png` is the reference image (README only, never shipped).

- **Files:**

| File | What | viewBox |
|---|---|---|
| `icon.svg` | the icon: blue rounded square, white resume page, teal growth-arrow badge | 512 × 512 |
| `logo-wordmark-light.svg` / `-dark.svg` | icon + name, text as outlines | 1085 × 256 (tight) |
| `logo-full-light.svg` / `-dark.svg` | icon + name + tagline, text as outlines | 1177 × 360 (artwork 1065 × 256 at 60, 52) |

- **Light and dark:** two `<img>`s switched by the `.dark` class (`dark:hidden` / `hidden dark:block`), both sized from the file's viewBox, so nothing shifts; the dark one is `loading="lazy"`, so it's fetched only when shown. The files carry their own colours: never recolour them with CSS.
- **Accessible name:** when the logo is the only label, `alt="JobTechUko"` (full: "JobTechUko — Your first job starts with an honest resume", from `PRODUCT_NAME` and `LOGO_ARTWORK_TAGLINE`: the tagline drawn in that artwork, until it is redrawn with `PRODUCT_TAGLINE`, "Your next job starts with an honest resume"). As a link, the link is named (`label`, e.g. "JobTechUko — Dashboard") and the images are `alt=""`. The mark is decorative (`alt=""`): it sits in dialogs with their own title.
- **Variants:**

| Variant | What | Where |
|---|---|---|
| `mark` | icon only | onboarding and workspace tour dialogs |
| `wordmark` | icon + name | app and marketing headers, footer, 404 and error pages |
| `full` | icon + name + tagline | landing hero, log-in and sign-up pages, the dashboard's empty state, the OG image |

- **Sizes** (height of the artwork, i.e. the icon): header 24px on phones, 28px from `sm`; `md` 28px; `lg` 40px, but the `full` logo at `lg` is **56px, 64px from `sm`** (its name is smaller relative to the icon); `xl` 48px. The full file's padding is trimmed with negative margins, so the logo's box is the artwork itself. **Minimum:** the mark 20px, the wordmark 24px (below that "Uko" is hard to read). As a link it is at least 44px tall (tap target).
- **Clear space:** at least half the icon's height on every side, free of other text, icons or edges.
- **Don't:** retype the name or tagline in any font, recolour any part, stretch or squash it, rotate it, add shadows, glows or outlines, or separate "JobTech" and "Uko".
- **Cost:** wordmark files ~6 KB each, full ~31 KB each (both compress well); only the current theme's file is downloaded.
- **Raster icons:** `scripts/build-brand-icons.py` renders `icon.svg` into `app/icon.png`, `app/apple-icon.png` and `app/favicon.ico`; re-run it after changing the icon.
- **OG image** (`app/opengraph-image.tsx`): the outlined `logo-full-light.svg` (viewBox cropped to the artwork in memory) on white. The headline, subline and pill under it use Plus Jakarta Sans 400 and 800 TTFs from `scripts/build-og-fonts.py` (read at build time from `apps/web/assets/brand/`, never served).
