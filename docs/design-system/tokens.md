# JobTechUko design tokens

Source of truth for values: `apps/web/app/globals.css` (`:root` = light, `.dark` = dark). Components use the **Tailwind utilities** generated from these tokens (`bg-primary`, `text-muted-foreground`, `shadow-sm`, `font-heading`, …), never the raw values.

Contrast ratios are WCAG 2.x, computed with the check script used in planning. **Any new color pair must be checked and added here.**

## Color

| Token | Light | Dark | Contrast (light / dark) | Usage |
|---|---|---|---|---|
| `background` | `#F8FAFC` | `#0B1220` | n/a | page |
| `foreground` | `#0F172A` | `#E2E8F0` | 17.1 / 15.2 on background | body text |
| `card`, `popover` | `#FFFFFF` | `#111A2E` | n/a | surfaces |
| `card-foreground`, `popover-foreground` | `#0F172A` | `#E2E8F0` | 17.9 / 14.1 on card | text on surfaces |
| `primary` | `#0369A1` | `#38BDF8` | 5.9 (text on card) / 8.1 | CTA, links |
| `primary-foreground` | `#FFFFFF` | `#082F49` | 5.9 / 6.5 on primary | text on CTA |
| `primary-hover` | `#075985` | `#7DD3FC` | 7.6 / 8.3 with primary-foreground | CTA hover (used instead of opacity, which lowers contrast) |
| `secondary` | `#EEF2F7` | `#1A2540` | n/a | quiet buttons |
| `secondary-foreground` | `#0F172A` | `#E2E8F0` | ≥ 14 | |
| `muted` | `#EEF2F7` | `#1A2540` | n/a | muted surfaces, skeletons |
| `muted-foreground` | `#475569` | `#94A3B8` | 7.2 on background, 6.7 on muted / 6.8 on card | secondary text |
| `accent` | `#E0F2FE` | `#0C2A44` | n/a | hover and selection surfaces |
| `accent-foreground` | `#0C4A6E` | `#BAE6FD` | 8.2 / ≥ 10 | text on accent |
| `success` | `#15803D` | `#4ADE80` | 5.0 / 10.0 on card | positive states (plus an icon) |
| `success-foreground` | `#FFFFFF` | `#052E16` | ≥ 5 | text on success |
| `highlight` | `#FEF3C7` | `#422006` | n/a | credits badge background |
| `highlight-foreground` | `#92400E` | `#FDE68A` | 6.4 / 11.7 on highlight | credits badge text |
| `destructive` | `#DC2626` | `#F87171` | 4.8 on card and popover / 6.3 | error text, destructive menu items |
| `destructive-foreground` | `#FFFFFF` | `#450A0A` | 4.8 / 5.8 on destructive | delete buttons and focused destructive menu items (solid) |
| `destructive-hover` | `#B91C1C` | `#FCA5A5` | 6.5 / 8.5 with destructive-foreground | delete button hover |
| `overlay` | `rgb(15 23 42 / 0.45)` | `rgb(0 0 0 / 0.6)` | n/a | dialog backdrop (scrim) |
| `brand-accent` | `#2563EB` | `#60A5FA` | 4.9 on background, 5.2 on card, 4.5 on accent / 7.4, 6.8, 5.8 | decorative accent (the dashboard backdrop); the logo's "Uko" is in the SVG files, not this token |
| `brand-gradient-from` → `brand-gradient-to` | `#0369A1` → `#4338CA` | `#075985` → `#3730A3` | white text 5.9 / 7.9 (light), 7.6 / 9.9 (dark) at both stops | final CTA banner, headline underline (`from-brand-from to-brand-to`) |
| `brand-gradient-foreground` | `#FFFFFF` | `#FFFFFF` | as above | text on the brand gradient |
| `border` | `#E2E8F0` | `#1E293B` | decorative | dividers, card outlines |
| `input` | `#64748B` | `#64748B` | 4.8 / 3.6 on card (≥ 3 non-text) | form-field borders |
| `ring` | `#0369A1` | `#38BDF8` | 5.7 / 8.7 on background (≥ 3) | focus ring |

Rejected:
- slate-400 `#94A3B8` for input borders: 2.56:1 on white, below the 3:1 non-text minimum.
- shadcn's default `text-destructive` on a `destructive/10` tint for delete buttons and focused menu items: about 4.2:1. These now use solid `destructive` with `destructive-foreground`.
- `hover:bg-primary/80`: transparency lowers the contrast of the white label. `primary-hover` is used instead.

All 32 UI pairs × 2 themes are re-checked by parsing `globals.css` (including the dashboard strength rings: `highlight-foreground` on card, `primary` and `success` on their `muted` track, 3:1 non-text). The script is described in CLAUDE.md under "Design rules", and the latest run passed all 64.

## Radius

| Token | Value |
|---|---|
| `--radius` | `0.6rem` (9.6px) |
| `rounded-sm` / `md` / `lg` / `xl` / `2xl` | 5.76 / 7.68 / 9.6 / 13.44 / 17.28px (calculated from `--radius`) |

## Shadow (slate-tinted)

| Token | Light | Dark |
|---|---|---|
| `shadow-xs` | `0 1px 2px rgb(15 23 42 / 0.05)` | `0 1px 2px rgb(0 0 0 / 0.4)` |
| `shadow-sm` | `0 1px 3px rgb(15 23 42 / 0.06), 0 1px 2px rgb(15 23 42 / 0.04)` | `0 1px 3px rgb(0 0 0 / 0.5)` |
| `shadow-md` | `0 6px 16px -4px rgb(15 23 42 / 0.10), 0 2px 4px rgb(15 23 42 / 0.05)` | `0 6px 16px -4px rgb(0 0 0 / 0.6)` |
| `shadow-lg` | `0 16px 40px -8px rgb(15 23 42 / 0.18)` | `0 16px 40px -8px rgb(0 0 0 / 0.7)` |

## Typography

| Token | Value |
|---|---|
| `--font-sans`, `--font-heading` | Plus Jakarta Sans (`--font-jakarta`, loaded with `next/font`), then system-ui and sans-serif as fallbacks |
| Body | 16px / 1.6, weight 400 |
| Headings | weight 700, tracking −0.01em to −0.02em, `text-wrap: balance` |
| Scale | 14 · 16 · 18 · 20 · 24 · 30 · 36 · 48 (desktop hero) |

## Motion

Product controls use CSS transitions. Base UI supplies the trigger origin and presence attributes. Dialogs mounted already open use CSS starting styles. Immediate parent unmounts cannot show an exit transition. Do not postpone a save or cancel action to wait for motion.

| Token | Value | Usage |
|---|---|---|
| `--ui-out` | cubic-bezier(.2,.8,.2,1) | Dialogs and anchored surfaces |
| `--ui-snap` | cubic-bezier(.23,1,.32,1) | Pointer feedback |
| `--ui-press` / `--ui-release` | 120 / 100ms | Press to .98 scale and release |
| `--ui-menu` | 160ms | Popover and menu from .97 scale |
| `--ui-dialog` | 210ms | Dialog from 6px below centre |
| `--ui-dismiss` | 130ms | Reverse the opening path |
| `--ui-toast` | 400ms ease | Sonner stack, opacity and transform |

Keyboard operation bypasses popup transitions. Reduced motion keeps a short opacity change and removes travel. Dashboard text renders immediately. The earlier general duration tokens (150, 220, 320ms) and ease-out curve remain for other consumers and are mirrored in `apps/web/components/motion/tokens.ts`.

## Sizing

| Thing | Below 1024px or any coarse pointer | Pointer-only desktop |
|---|---|---|
| Button (default) | 44px (`h-11`) | 36px (`h-9`) |
| Icon button | 44×44 | 36×36 |
| Input | 44px, 16px below sm and 14px from sm | 36px, 14px text |
| Menu item | min 44px | min 32px |
| Gap between touch targets | ≥ 8px | ≥ 8px |
