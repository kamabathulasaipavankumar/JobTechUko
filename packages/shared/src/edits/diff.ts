/**
 * Word-level diff for showing a change proposal (before vs after). LCS over
 * words, keeping whitespace attached, so joining all segments of one side
 * rebuilds that side exactly. Falls back to "all removed, all added" for very
 * long texts (keeps it cheap on phones).
 */
export type DiffSegment = {
  type: "same" | "removed" | "added";
  /** The text as it appears AFTER the change ("same" and "added"), or before it ("removed"). */
  text: string;
  /** For "same" segments whose punctuation changed: the text as it appeared before. */
  beforeText?: string;
};

/** Text of one side: join the "same" and "removed" segments (before) or "same" and "added" (after). */
export function diffSide(segments: readonly DiffSegment[], side: "before" | "after"): string {
  return segments
    .filter((s) => s.type === "same" || s.type === (side === "before" ? "removed" : "added"))
    .map((s) => (side === "before" && s.type === "same" ? (s.beforeText ?? s.text) : s.text))
    .join("");
}

const MAX_CELLS = 40_000;

function tokens(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}

export function diffWords(before: string, after: string): DiffSegment[] {
  const a = tokens(before);
  const b = tokens(after);
  if (a.length * b.length > MAX_CELLS) {
    return [
      ...(before ? [{ type: "removed" as const, text: before }] : []),
      ...(after ? [{ type: "added" as const, text: after }] : []),
    ];
  }
  // Compare words without trailing punctuation, so "seasons" -> "seasons," isn't a change.
  const key = (t: string) => t.trim().replace(/[.,;:!?]+$/, "");
  // lcs[i][j] = LCS length of a[i..] and b[j..]
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i]![j] = key(a[i]!) === key(b[j]!) ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: DiffSegment[] = [];
  const push = (type: DiffSegment["type"], text: string, beforeText?: string) => {
    const last = out.at(-1);
    if (last && last.type === type) {
      if (type === "same") last.beforeText = (last.beforeText ?? last.text) + (beforeText ?? text);
      last.text += text;
      if (type === "same" && last.beforeText === last.text) delete last.beforeText;
    } else {
      out.push(type === "same" && beforeText !== undefined && beforeText !== text ? { type, text, beforeText } : { type, text });
    }
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (key(a[i]!) === key(b[j]!)) {
      push("same", b[j]!, a[i]!);
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      push("removed", a[i++]!);
    } else {
      push("added", b[j++]!);
    }
  }
  while (i < a.length) push("removed", a[i++]!);
  while (j < b.length) push("added", b[j++]!);
  return out;
}
