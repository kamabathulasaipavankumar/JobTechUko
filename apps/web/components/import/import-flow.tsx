"use client";

import type { ImportResult } from "@jobtechuko/shared";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { ImportReview } from "./import-review";
import { ImportUpload, type ImportUsage } from "./import-upload";

/**
 * Import: upload (or paste) → review → create. The parsed result is kept in
 * sessionStorage (this tab only, the user's own data) so a reload doesn't lose
 * an import that was already counted; it's cleared on create or cancel.
 */
export function ImportFlow({
  userId,
  usage,
  initialSource,
}: {
  userId: string;
  usage: ImportUsage | null;
  initialSource: "upload" | "paste";
}) {
  // "resumora:" is the product's old name, kept on purpose (an import in progress survives the rename).
  const storageKey = `resumora:import:v1:${userId}`;
  // A result kept from before a reload (read once on the client; null on the server).
  const stored = useSyncExternalStore(noSubscribe, () => readStorage(storageKey), () => null);
  const restored = useMemo(() => parseStored(stored), [stored]);
  // undefined = nothing chosen in this visit yet: fall back to the restored result.
  const [current, setResult] = useState<ImportResult | null | undefined>(undefined);
  const result = current === undefined ? restored : current;

  const keep = useCallback(
    (next: ImportResult | null) => {
      try {
        if (next) sessionStorage.setItem(storageKey, JSON.stringify({ result: next }));
        else sessionStorage.removeItem(storageKey);
      } catch {
        // Not critical: only a reload would lose the review.
      }
    },
    [storageKey],
  );

  return result ? (
    <ImportReview
      result={result}
      onDone={(reason) => {
        keep(null);
        // Next may preserve this route across dashboard visits. A discarded
        // review must leave both storage and the mounted component.
        if (reason === "discard") return setResult(null);
        // During creation keep edits mounted so a failed write can be retried.
        setResult((c) => (c === undefined ? result : c));
      }}
      onRestore={() => keep(result)}
    />
  ) : (
    <ImportUpload
      usage={usage}
      initialSource={initialSource}
      onParsed={(next) => {
        keep(next);
        setResult(next);
        window.scrollTo({ top: 0 });
      }}
    />
  );
}

const noSubscribe = () => () => {};

function readStorage(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null; // storage blocked: stay on the upload step
  }
}

function parseStored(raw: string | null): ImportResult | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { result?: ImportResult } | null;
    return saved?.result?.resume?.schemaVersion === 2 ? saved.result : null;
  } catch {
    return null;
  }
}
