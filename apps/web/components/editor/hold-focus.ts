/**
 * Keeps focus on a field the app just jumped to (the dashboard's "Open to
 * fill"), for a short while after the jump. The page we came from can still
 * take focus as it goes away: a closing dialog returning focus to its trigger,
 * a modal's `inert` that makes the first focus() fail silently, a re-render.
 *
 * `place()` performs the jump and returns the element that got focus (or null
 * when it couldn't be focused yet). Every frame, until the user clicks, taps
 * or presses a key, or `ms` pass: if focus isn't on that element, put it back
 * (or retry the jump). The user's own input always ends the hold at once, so
 * it never fights them. Returns a cancel function.
 */
export function holdFocus(place: () => HTMLElement | null, ms = 2_000): () => void {
  let field = place();
  let frame = 0;
  let done = false;
  const until = performance.now() + ms;

  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("keydown", stop, true);
  };
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("keydown", stop, true);

  const tick = () => {
    if (done) return;
    if (performance.now() > until) return stop();
    if (!field?.isConnected) field = place();
    else if (document.activeElement !== field) {
      field.focus({ preventScroll: true });
      // Still refused (inert, hidden): jump again, which also re-finds the field.
      if (document.activeElement !== field) field = place();
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return stop;
}

/** The focused element when it's a form field, else null. */
export function focusedField(): HTMLElement | null {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? el : null;
}
