"use client";

import { A4 } from "@jobtechuko/templates";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { inlineError, describe, insertPlainText, type InlineBridge, type InlineField } from "./inline-text";

type Props = {
  pages: RefObject<HTMLDivElement | null>;
  field: InlineField;
  value: string;
  bridge: InlineBridge;
  stale?: () => void;
  finish: (direction?: number) => void;
};

/** A single control in the preview region, independent of page and block keys.
 * Even a one-line field can wrap on paper, so each uses a textarea. */
export function InlineEditor({ pages, field, value, bridge, finish, stale }: Props) {
  const { section, label, key, field: name } = describe(field);
  const entry = typeof field !== "string" && "itemId" in field;
  const multiline = name === "summary" || name === "description";
  const heading = typeof field !== "string" && !entry;
  const input = useRef<HTMLTextAreaElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  const caret = useRef<number | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [rejection, setRejection] = useState("");
  const text = pending ?? value;
  const error = rejection || inlineError(field, text);
  const description = useId();

  function change(next: string) {
    setRejection("");
    if (composing.current) {
      setPending(next);
      return;
    }
    if (!multiline && /[\r\n]/.test(next)) {
      setRejection("Use one line for this field.");
      return;
    }
    // Invalid edits remain in RHF and are excluded from document saves
    // by the same resolver as direct form input.
    const invalid = !!inlineError(field, next);
    if (heading) {
      setPending(invalid || next !== next.trim() ? next : null);
      if (!invalid) bridge.title?.(field.section, next.trim());
      return;
    }
    setPending(invalid || (entry && !next.trim() && !!next) ? next : null);
    bridge.reportInvalid?.(field, invalid);
    bridge.userInput(section);
    const handle = bridge.registry.get(section);
    if (entry) {
      if (!handle?.writeEntry?.(field, next)) stale?.();
    } else handle?.writeText?.(field, next);
  }

  function insert(plain: string) {
    const el = input.current;
    if (!el || !plain || composing.current) return;
    const next = insertPlainText(text, el.selectionStart, el.selectionEnd, plain);
    if (multiline || !next.value.includes("\n")) caret.current = next.caret;
    change(next.value);
  }

  const previousTop = useRef<number | null>(null);
  useLayoutEffect(() => {
    const root = pages.current;
    const el = input.current;
    const box = el?.parentElement;
    const region = box?.offsetParent;
    const anchor = root?.querySelector<HTMLElement>(`[data-find="${key}"]`);
    const line = entry ? anchor : anchor?.parentElement;
    const page = anchor?.closest("article");
    if (!root || !el || !box || !region || !anchor || !line || !page) return;
    // Only reserve the edited fragment. Its siblings and separators stay printed.
    if (entry) Object.assign(anchor.style, {
      display: "inline-block", maxWidth: "100%", minWidth: "1ch", verticalAlign: "top",
    });
    anchor.setAttribute("aria-hidden", "true");
    anchor.style.visibility = "hidden";
    // Preserve line breaks and trailing newlines while editing multiline
    // text so the next printed block remains below the growing control.
    anchor.style.whiteSpace = "pre-wrap";
    const align = () => {
      const rect = line.getBoundingClientRect();
      const origin = region.getBoundingClientRect();
      const scale = page.getBoundingClientRect().width / A4.widthPx;
      if (!scale || !rect.width) return;
      const css = getComputedStyle(line);
      const left = rect.left - origin.left;
      const top = rect.top - origin.top;
      Object.assign(box.style, {
        left: left + "px", top: top + "px", width: rect.width / scale + "px",
        transform: `scale(${scale})`,
      });
      Object.assign(el.style, {
        fontFamily: css.fontFamily, fontSize: css.fontSize, fontWeight: css.fontWeight,
        fontStyle: css.fontStyle, letterSpacing: css.letterSpacing, lineHeight: css.lineHeight,
        textTransform: css.textTransform, textAlign: css.textAlign, color: css.color, height: rect.height / scale + "px",
      });
      if (el.scrollHeight > el.clientHeight) el.style.height = el.scrollHeight + "px";
      if (note.current) Object.assign(note.current.style, {
        top: top - 6 + "px", left: Math.max(0, left) + "px",
      });
      // Compensate for a new page above this block, without fighting manual scrolling.
      const scroller = region.parentElement?.parentElement;
      if (previousTop.current !== null && scroller && Math.abs(top - previousTop.current) > 24) {
        scroller.scrollTop += top - previousTop.current;
      }
      previousTop.current = top;
    };
    align();
    if (caret.current !== null) {
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
    const observer = new ResizeObserver(align);
    observer.observe(line);
    observer.observe(page);
    observer.observe(root);
    root.addEventListener("scroll", align, true);
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", align, true);
      if (entry) for (const prop of ["display","max-width","min-width","vertical-align"]) anchor.style.removeProperty(prop);
      anchor.removeAttribute("aria-hidden");
      anchor.style.removeProperty("visibility");
      anchor.style.removeProperty("white-space");
    };
  });

  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
    input.current?.scrollIntoView?.({block: "nearest", inline: "nearest"});
    input.current?.select();
  }, [field]);

  return (
    <>
      <div className="absolute z-10 origin-top-left">
        <textarea
          ref={input}
          id={description + "-input"}
          data-inline-input={name}
          aria-label={"Edit " + label + " on the page"}
          aria-invalid={!!error}
          aria-describedby={description}
          rows={1}
          value={text}
          className="pointer-events-auto block w-full resize-none overflow-hidden rounded-[2px] border-0 bg-transparent p-0 outline-2 outline-offset-2 outline-brand-accent aria-invalid:bg-background aria-invalid:text-foreground aria-invalid:outline-destructive"
          style={{ overflowWrap: "anywhere" }}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={e => {
            composing.current = false;
            change(e.currentTarget.value);
          }}
          onChange={e => change(e.currentTarget.value)}
          onPaste={e => { e.preventDefault(); insert(e.clipboardData.getData("text/plain")); }}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); insert(e.dataTransfer.getData("text/plain")); }}
          onBlur={e => {
            if (note.current?.contains(e.relatedTarget)) return;
            if (composing.current) {
              composing.current = false;
              change(e.currentTarget.value);
            }
            finish();
          }}
          onKeyDown={e => {
            if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (heading && e.altKey && e.key === "ArrowUp") {
              e.preventDefault();
              note.current?.querySelector("button")?.focus();
              return;
            }
            const modifier = e.ctrlKey || e.metaKey;
            const k = e.key.toLowerCase();
            if (modifier && (k === "z" || k === "y")) {
              e.preventDefault();
              setRejection("");
              if (pending !== null && heading) setPending(null);
              else if (pending !== null) change(value);
              else if (k === "y" || e.shiftKey) bridge.redo();
              else bridge.undo();
            } else if (e.key === "Escape") {
              e.preventDefault();
              if (pending !== null && heading) setPending(null);
              else if (pending !== null) change(value);
              finish(0);
            } else if (e.key === "Tab" || (e.key === "Enter" && (!multiline || modifier))) {
              e.preventDefault();
              if (!error) finish(e.key === "Tab" ? (e.shiftKey ? -1 : 1) : 0);
            }
          }}
        />
      </div>
      <div ref={note} id={description} className={heading && !error ? "absolute z-20 -translate-y-full" : error ? "absolute z-20 -translate-y-full rounded-md border border-destructive bg-background px-2 py-1 text-sm text-destructive shadow-sm" : "sr-only"}>
        {heading && <span className="sr-only">Alt+Up for Use default</span>}
        {heading && <button type="button" className="pointer-events-auto rounded-md border bg-background px-2 py-1 text-sm shadow-sm"
          onMouseDown={event => event.preventDefault()}
          onBlur={event => { if (event.relatedTarget !== input.current) finish(); }}
          onClick={() => { bridge.title?.(field.section); finish(0); }}>Use default</button>}
        {error ? <span role="alert">{error}</span> : heading ? null : "Escape returns to preview. Use Undo to revert."}
      </div>
    </>
  );
}
