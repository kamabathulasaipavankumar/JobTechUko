# Edit on the page

**Phases 1–4 shipped**

Click to find works in Edit mode. On a wide split view, turn on **Edit on the page** to type directly in supported fields. Keep analysis highlights, proposed changes, tailoring review, import review and thumbnails read-only. A saved tailored copy in Edit mode works like any other resume.

## Phase 1 — Click to find

- Single-click printed text in Live preview to select the section, expand the matching entry through the registry, wait for its controls to mount, focus the exact field, scroll it into view and briefly highlight it. Resolve dates, links and skills to their form controls. Composite or ambiguous text goes to the entry’s first field. If a target disappeared, announce that and refresh the selection without focusing a different row.
- The preview has one tab stop. Arrow keys move the visible selection in reading order and announce the field and entry. Enter finds it in the form. Tab and Shift+Tab leave the navigator. Respect reduced motion and keep the focus indicator when the highlight fades.
- On phones, tap printed text to select it, then use **Edit in form** from Preview to switch to the Edit bottom tab and perform the same reveal and focus sequence.
- Build only the shared leaf metadata, typed ID-based resolver and navigation described below. No overlay, preview typing, document writes, save or history events from navigation.

## In-place editing from Phase 2

On wide screens, **Edit on the page** above Live preview defaults off. Persist only this boolean per device in `localStorage`. Read it after hydration and default off if storage is unavailable. With the toggle off, retain Click to find. With it on, supported fields open in place and all other fields still use Click to find. Both panes share the same document, save indicator, Undo and Redo.

## What students can edit

| Printed text | Destination and limits |
| --- | --- |
| Name, headline, summary | `personal.fullName` (required, 100), `personal.headline` (120), `summary` (600). |
| Section heading | `meta.style.layout.sectionTitles[section]` via the existing Advanced layout title updater. Edit the original case, display template casing. Use `SectionTitleSchema` (1–40, letter required, no brackets or line breaks). **Use default** removes just that override. |
| Experience | Role (100), organization (150), location (100), bullets (8 × 300). |
| Projects | Name (100), organization (150), role (100), description (500), bullets (6 × 300). |
| Education | Institution (150), degree and field of study (100 each), highlights (5 × 300). |

Only expose a direct editor where one printed fragment maps to one source value. Never parse separators, prefixes, merged imported degree text or composite rows back into fields. For ambiguous text, find the first field of the matching entry. Keep dates and ranges in their paired form controls (Present, validation and imported display), contacts and links in validated inputs, and skills, technologies, grades and other structured values in their own controls. Click a date to focus its form control. Keep other sections' entry text, creating entries, reordering, styling and template selection in existing controls for v1. No invisible click zones for missing sections.

## Shared rendering and data flow

- In `packages/templates/src/document.tsx`, preserve existing `targetKey` and `data-target` highlights. A wrapper may repeat across pages or span several values. Add optional precise field metadata at the text leaves through `primitives.ts` and `dom.tsx`, including the first bullet inside the entry head and subsequent list blocks. Use separate inline spans for role and employer without changing separators or typography. Only the editable HTML preview opts in. All 15 presets and Your original layout use this path. No template-specific editors.
- Use a typed allowlist of section, persisted item ID, field and optional bullet index. Resolve against the latest document on each event. Never use React Hook Form's `rowKey`, a visual row number or an arbitrary DOM path. From Phase 2 onward, apply the following write safeguards. Bullets are strings, so check the expected list snapshot as well as index. Reject stale, reordered or missing targets and offer to reopen the current field. A deferred preview must never overwrite newer typing.
- Extend the handles in `apps/web/components/editor/section-registry.tsx` with typed field writes. In `list-section.tsx` resolve IDs against current form values and reuse form setters, validation, cleanup and subscriptions. Reuse Basics and Summary form handlers too. Read the latest valid form before starting. If a section has invalid pending edits, reveal them instead of resetting it. Keep collapsed rows and sibling edits intact. Route headings through the style updater with a distinct history label.
- `use-editor-document.ts` remains the sole document owner. One valid change follows the form's existing `update` → `pruneImportDisplay` → history → `schedule` path. Keep section grouping, no-op detection, redo invalidation and `use-autosave.ts` (1,500 ms debounce, flush, retry and save status). No parallel save, history stack or full-form reset per keystroke. Local input holds only composition or temporarily invalid text. Surface invalid state through existing validity checks and block export/navigation that would discard it.
- Preserve the 400 ms section-scoped reset echo guard. Distinguish explicit user input from reset notifications at the form boundary so a genuine same-section edit immediately after Undo records once even inside the window. Never force-record every subscription. Undo/Redo uses the existing restore path, refreshes both panes and re-resolves focus. Keep both `use-editor-document.test.ts` regressions (reset echo preserves redo and template change after redo is separate).

## In-place interaction and accessibility (Phases 2–4)

- Single click or keyboard activation opens a native input or auto-growing textarea positioned over the text. No double-click requirement. Thin hover outline, visible focus ring and pencil cue, with no added document padding. Use one persistent editor outside the paginated subtree. Match the text metrics and zoom, hide only the active printed glyphs visually, keep their measured space and avoid duplicate accessible text. Expose the raw value without generated punctuation.
- Keep the single preview tab stop and arrow navigation. Enter activates the selected field. While typing, arrow keys move the caret. Label fields “Edit job title, Experience 1” or “Edit bullet 2, Project 1”. Announce position, validation errors and bullet changes without announcing every keystroke.
- Enter finishes a single line. In multiline prose Enter inserts a newline where the form permits it and Ctrl/Cmd+Enter finishes. Tab and Shift+Tab finish and leave the preview in the corresponding direction. Blur finishes valid edits. Escape exits to the field navigator, retaining valid edits already autosaved and discarding only uncommitted invalid input. Explain “Undo to revert” on entry. Preserve native selection and IME composition. Use the form editor's undo shortcuts and toolbar.
- Enter at the end of a bullet or **Add bullet** opens a temporary next row. Commit only when nonblank and within the list cap. Escape cancels an empty new row. Use explicit **Remove bullet** with Undo, then focus the next bullet, previous bullet or Add control. Never silently delete a cleared bullet on blur. Offer Add for empty lists and optional fields through a contextual toolbar. Placeholders are hints only and never enter saved text.
- Use plain-text paste and drop only. Normalize line endings, reject unsupported line breaks and show over-limit errors without silently truncating. Reuse `packages/shared/src/schemas/resume.ts` and `style.ts` validators and test limits for drift. Render escaped React text only. No HTML injection, rich clipboard markup or arbitrary field setters.
- **Phones:** retain the Edit and Preview bottom tabs. Enable direct typing only in the existing wide split view with sufficient preview space. Shrunk A4 lines cannot provide reliable touch targets alongside a virtual keyboard. Offer a 44px **Edit in form** action from Preview that switches to Edit and focuses the selected field as in Phase 1. On resize, preserve pending input and transfer focus to the corresponding form before removing the overlay.

## Pagination, saving and safety

Keep `resume-preview-pane.tsx`'s deferred rendering, font readiness, `measureBlocks`, `paginate`, ResizeObserver and final break reporting. Input responds synchronously. Allow the normal text to wrap and move blocks as it does today. Re-anchor the same input by field identity after layout, compensating preview scroll for the active line's movement across a break. Preserve selection and never remount the editor or reset zoom. Measure only the active anchor once per frame, reuse delegated events and profile typing in a long multi-page fixture. No per-field observers or second pagination engine.

Keep page count and overflow guidance live. Fit to one page remains explicit with existing floors. Never clip, auto-shrink while typing or lose a second page. Finish valid input and use existing save and final pagination checks for the current revision before download. Keep PDF and Word renderers unchanged. No editor controls, metadata or placeholders in exports.

Keep the server consent gate, `requireCurrentConsent`, ownership checks and save endpoint unchanged. No AI, quota, schema migration or new storage. Scope each session and save to the open resume ID. Discard stale callbacks when changing documents. Editing a tailored copy must never write to its base, job, email or letter.

## Delivery and acceptance

Each PR ships independently with green typecheck, lint, unit, build and relevant Playwright checks. Use synthetic resumes and fake AI only.

### Performance verification

The release budget is a normal p95 below 50 ms. For Phase 4 the 4× CPU ceiling is 54.8 ms (Phase 3 plus 5 ms). Timings in milliseconds come from local Chrome runs on a synthetic two-page Classic resume.

| Phase | Field | Normal p50 / p95 | 4× CPU p50 / p95 |
| --- | --- | --- | --- |
| 1 | Form to preview | 30.9–47.3 range, six samples | Unmeasured |
| 2 | Inline name | 12.0 / 16.4 | 37.7 / 48.2 |
| 3 | Experience role | 13.8 / 23.8 | 44.7 / 49.8 |
| 4 | Experience bullet across a break | 14.1 / 20.1 | 36.7 / 52.1 |

Phase 4 used the production build in Chrome 158 on an Intel Core i5-1335U. Use the long fixture in `e2e/bullet-pages.ts` at 1440×900. Find the wrap threshold for the last bullet on page one. Start seven characters below it, type 15 wide W characters and backspace 15 times. Repeat with Playwright CDP CPU throttling at 4×. Start at keydown and sample the first animation frame where the printed leaf and input both match and the measured block heights and gaps predict the actual page split. Check all 30 samples per rate and confirm the second page starts at both block 24 and block 23 during the run.

Inline bullets use a snapshot of the entire raw form list including empty controls. An empty new row is preview-only. A cleared existing line keeps the last valid document value until replacement or explicit removal. Alt+Up moves focus to the contextual actions. A stale snapshot sends the student back to the form. Each editing session groups its writes in history, while each removal is separate.

1. **Click to find.** Ship navigation alone. Unit-test leaf mapping across all presets and original layout, rejected paths, reordered IDs and ambiguous entries. In `e2e/edit-on-page.spec.ts` check collapsed rows, exact focus, scroll and highlight, dates, links, skills, keyboard-only navigation and the 375px tab transition. Verify no edits, saves or history changes. Stop for the owner’s decision after live use.
2. **Name, headline and summary.** Add the persistent desktop toggle, stable editor and shared form bridge. Test default off, reload, unavailable storage and Click to find fallback. Unit-test paste, required/optional fields, IME and length boundaries. Component-test both directions, invalid edits, save retry and immediate typing after undo. Extend `e2e/edit-on-page.spec.ts` for keyboard-only editing, autosave → reload → extracted PDF text, Undo/Redo across panes, mode exit and 375px tabs. Run existing workspace history tests.
3. **Headings and entry fields.** Add title override/reset, scalar entry targets and date/form handoff. Test merged fields, custom titles, reorder, stale IDs, imported formatting, collapsed rows and template switches. Check all presets plus original layout for unchanged inactive HTML dimensions, page breaks and PDF text. Verify a copy edit persists while the base stays unchanged.
4. **Bullets and highlights.** Add insertion/removal, count limits, stale-index protection and multi-page focus tests. Extend `e2e/pages.spec.ts` for typing across a break and back, caret stability, explicit fit and preview/PDF order. Check Word text and absence of affordances in both exports. Test slow saves, consent expiry, long documents and zoom.

In each implementation PR, add its feature branch to the **Review screenshots** branch list in `.github/workflows/ci.yml` so the screens project runs. Add `e2e/edit-on-page.screens.spec.ts` to the CI screenshot suite incrementally. Capture 1280 and 1920 idle, keyboard focus and the highlighted form destination in Phase 1. Later add active text, validation, heading reset and a bullet crossing pages. Capture 375 Preview and the return to Edit. Include a long name, custom heading and original layout. Compare inactive preview against existing layout screenshots.
