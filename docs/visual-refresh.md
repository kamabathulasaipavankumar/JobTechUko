# Visual refresh V0 · Design lab

**Recommendation — Product for the workspace.** At 1280px the editor is visible alongside the promise and the first resume card fits within the initial 800px. Compare Bright for a first visit and Editorial for a landing page that makes the editor screenshot easier to inspect. No rollout is implied.

## Try it locally

Run `pnpm --filter @jobtechuko/web dev` and open [/design-lab](http://localhost:3000/design-lab). Switch directions with the three buttons, follow Explore the workspace, then select the resume title or pencil. Save updates the sample card and bar together. Escape cancels. Switching directions or reloading resets the sample.

For captures, stop any dev server using the same Next build directory and run from the repository root

```sh
pnpm --filter @jobtechuko/web exec playwright test -c playwright.lab.config.ts
```

Open `apps/web/test-results/design-lab/`. Each direction has a full page, workspace and dialog PNG at widths 375 and 1280 (viewports 375×812 and 1280×800). The local project starts its own dev server on 127.0.0.1 port 3197. The standard CI screens project uses a production build where this route returns 404, so it skips these cases. Vercel previews are also explicitly excluded.

The shared screenshot is a Chrome capture of the real editor at 1190px wide, below the account header. It uses the synthetic sample resume and a local mock backend. The score belongs to that sample. There are no live accounts, network saves, AI calls or third-party claims in the examples.

## Design choices

All directions keep the brand artwork and existing Plus Jakarta Sans. No new font, colour or dependency needs approval. Values below are light tokens from `apps/web/app/globals.css`. Radius values assume a 16px root. Shadow names map directly to the existing elevation tokens.

| Direction | Palette and checked contrast | Shape and rhythm | Type in px | Where it fits and risk |
|---|---|---|---|---|
| Editorial | card #ffffff with card-foreground #0f172a (17.85:1), primary #0369a1 on card (5.93:1), muted-foreground #475569 on card (7.58:1) | 7.2px corners, flat ruled rows, 24px card padding, 20px hero gap, 48px to image | 48–88 heading at 700, 24 section, 18 card, 16–19 body, 14 metadata | Landing and guidance pages. Split headline and explanation above a wide editor image. Large type pushes the preview below the fold on shorter displays. |
| Bright | accent #e0f2fe with accent-foreground #0c4a6e (8.24:1), highlight #fef3c7 with highlight-foreground #92400e (6.37:1) | 21.6px corners, elevation-md, 32px padding (20px phone card), 20px hero gap | 44–76 heading at 800, 24 section, 18 card, 16–19 body, 14 metadata | First visit, onboarding and first-resume empty state. Centred stack feels welcoming but tall repeated cards slow scanning. |
| Product | background #f8fafc with foreground #0f172a (17.06:1), primary #0369a1 on background (5.67:1), muted-foreground #475569 on background (7.24:1) | 9.6px corners, elevation-sm, 16px card padding and hero gap, 24px between tasks | 40–58 heading at 700, 18 section and card, 16–19 body, 14 metadata | Dashboard, editor and dense lists. Side-by-side proof at desktop, stacked on phones. Small screenshot text needs a larger view if used for teaching. |

Shared actions use primary-foreground #ffffff on primary #0369a1 (5.93:1). Input #64748b against card is 4.76:1. Ring #0369a1 against card is 5.93:1. Border #e2e8f0 only separates surfaces. Dialog titles use 20px, input text 16px, and controls have a minimum 44px height. The dialog uses AppDialog with its existing maximum height, focus handling and scrolling body. The lab styles only apply to the lab and its own portal.

## Motion

| Direction | CSS cubic-bezier | Hero and one workspace reveal | Dialog enter and exit |
|---|---|---|---|
| Editorial | (.23, 1, .32, 1) | 420ms, 10px | 260ms |
| Bright | (.16, 1, .3, 1) | 480ms, 16px | 300ms |
| Product | (.2, .8, .2, 1) | 300ms, 6px | 210ms |

Hero text starts at 82% opacity. The screenshot follows by 60ms. IntersectionObserver disconnects on the first workspace intersection. The section stays readable without the observer. Button presses scale to .98 for 120ms. Popup transitions reverse from their current position, with a 200ms opacity transition on the backdrop. Reduced motion removes translation, stagger and press scale. Only opacity changes. There is no scroll interception or automatic carousel.

## Checks

The token checker passed 363 comparisons. The six local Chrome scenarios check style application, viewport width, navigation, dialog visibility, focus restoration, Escape and reduced-motion renaming. A local production build with the preview environment returned HTTP 404. Real devices, deployed routing, LCP and preference testing with students remain unverified.

## V1 · Product foundations

The shared radius is now 9.6px with the existing multipliers. The V0 directions above record the original comparison. The current values live in [the token reference](design-system/tokens.md). No colour values, fonts, dependencies, page copy or navigation changed. Cards and floating surfaces use a token border ring and the existing small shadow. Inputs keep a high-contrast boundary without elevation. Native selects and existing semantic badge spans receive shared CSS because there are no standalone Select or Badge primitives.

### Motion review

| Standard | Verdict | Evidence |
|---|---|---|
| Justified motion | Approve | Press acknowledges input. Popup appearance clarifies the active surface. The dashboard no longer hides text for entrance. |
| Frequency | Approve | Keyboard opening of Usage had no transition. Focus, typing and tab selection have no animated delay. |
| Responsive easing | Approve | Product ease-out for surfaces, strong ease-out for presses and Sonner's documented ease for stacking. |
| Duration | Approve | 100–210ms controls. Sonner's 400ms stack is the toast exception. |
| Origin | Approve | Usage used its measured anchor origin and .97 scale. Dialogs move 6px without scaling the form. |
| Interruptibility | Approve | Base UI transitions can reverse from their current values. A rapid Usage close and reopen followed by Escape worked. No timers delay actions. |
| Properties | Approve | Shared transitions target transform and opacity. Chrome logged both properties on the dialog and popover. No new layout animation. |
| Accessibility | Approve | Chrome reported no transform and opacity-only transitions in reduced motion. Escape restored focus. No information requires hover. |
| Asymmetric opening and closing | Block | Report a bug entered in 210ms and exited in 130ms. Add job entered in 210ms but its caller unmounts it immediately on Cancel. The same lifetime pattern exists for Delete account. Keep the component mounted through controlled close in a later screen change before claiming universal exits. |
| Cohesion | Approve | Shared CSS tokens and AppDialog dimensions keep the workspace stable. |

### Capture coverage

Compare landing, login, dashboard, editor, Jobs, Add job, Delete account, consent, tailoring, application email, usage and phone tabs in the local before/after archive. Six PNGs per screen cover 375×812, 768×1024 and 1280×800 on main and V1. These are production builds with synthetic local responses. The dashboard is empty, the email example shows a missing job and the phone tabs sample uses Analysis. No sampled document exceeded viewport width. Physical keyboards, real devices and complete seeded journeys remain CI or manual checks.

The regular screens project contains ui-audit, application-email, cover-letter, edit-on-page, import-original, jobs, layout, tailor and the dev-only design-lab spec. It skipped all 31 cases locally on both builds without the disposable CI account and stack. Separately, four ui-audit cases passed against local synthetic responses on both builds (public, authentication, deletion notice, dashboard/account). The standalone development lab passed all six combinations. The branch is in the CI review screenshots list. Verify the signed-in artifact before release.
