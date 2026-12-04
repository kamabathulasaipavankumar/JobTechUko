/**
 * Undo / redo history of whole-document snapshots (pure, immutable). The
 * editor records the document as it was BEFORE each change; undo returns that
 * snapshot and keeps the current one for redo.
 *
 * Typing is grouped: changes with the same `group` (e.g. the section being
 * typed in) less than COALESCE_MS apart are one step. Anything else (applying
 * a suggestion, a template change, an undo-toast restore) passes no group and
 * is always its own step.
 */

export const HISTORY_LIMIT = 50;
export const COALESCE_MS = 1000;

export type HistoryEntry<T> = { value: T; label: string };

export type History<T> = {
  past: readonly HistoryEntry<T>[];
  future: readonly HistoryEntry<T>[];
  /** The group and time of the last recorded change (for coalescing). */
  last?: { group: string; at: number };
};

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [] };
}

export type RecordOptions = {
  /** What the change was, for announcements ("Undid: typing in Projects"). */
  label: string;
  /** Changes in the same group within COALESCE_MS are one step. */
  group?: string;
  /** Milliseconds (Date.now()); a parameter so tests are deterministic. */
  at: number;
};

/** Records `previous` (the document before a change). A new change clears redo. */
export function recordChange<T>(history: History<T>, previous: T, { label, group, at }: RecordOptions): History<T> {
  const last = history.last;
  if (group && last && last.group === group && at - last.at < COALESCE_MS && history.past.length > 0) {
    return { past: history.past, future: [], last: { group, at } };
  }
  const past = [...history.past, { value: previous, label }].slice(-HISTORY_LIMIT);
  return { past, future: [], last: group ? { group, at } : undefined };
}

export type Step<T> = { history: History<T>; value: T; label: string } | null;

/** The document to go back to, or null when there is nothing to undo. */
export function undoStep<T>(history: History<T>, current: T): Step<T> {
  const entry = history.past.at(-1);
  if (!entry) return null;
  return {
    value: entry.value,
    label: entry.label,
    history: {
      past: history.past.slice(0, -1),
      future: [{ value: current, label: entry.label }, ...history.future].slice(0, HISTORY_LIMIT),
    },
  };
}

/** The document to go forward to, or null when there is nothing to redo. */
export function redoStep<T>(history: History<T>, current: T): Step<T> {
  const entry = history.future[0];
  if (!entry) return null;
  return {
    value: entry.value,
    label: entry.label,
    history: {
      past: [...history.past, { value: current, label: entry.label }].slice(-HISTORY_LIMIT),
      future: history.future.slice(1),
    },
  };
}
