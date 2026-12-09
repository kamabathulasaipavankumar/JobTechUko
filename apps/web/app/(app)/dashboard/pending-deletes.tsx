"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { deleteResume } from "./actions";

/** How long "Undo" stays offered before the resume is really deleted. */
export const UNDO_MS = 6000;

type PendingDeletes = {
  /** Resumes deleted in the UI whose server delete hasn't run yet. */
  hidden: ReadonlySet<string>;
  /** Hides the resume now; deletes it on the server when the Undo toast runs out. */
  remove: (id: string, title: string) => void;
};

const Context = createContext<PendingDeletes>({ hidden: new Set(), remove: () => undefined });
export const usePendingDeletes = () => useContext(Context);

/**
 * Delete with Undo (after the confirmation dialog): the card disappears at
 * once and a toast offers Undo for 6 seconds; then the server delete runs.
 * Navigating elsewhere in the app meanwhile runs the delete immediately (the
 * provider unmounts); only closing the tab within the 6 seconds keeps the resume.
 */
export function PendingDeletesProvider({ children, onRemoved }: { children: ReactNode; onRemoved?: () => void }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const unhide = useCallback((id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const remove = useCallback(
    (id: string, title: string) => {
      if (timers.current.has(id)) return;
      setHidden((prev) => new Set(prev).add(id));
      onRemoved?.();

      const commit = async () => {
        timers.current.delete(id);
        const result = await deleteResume(id);
        if (!result.ok) {
          unhide(id);
          toast.error(result.error ?? "Couldn't delete the resume. Please try again.");
        }
      };
      timers.current.set(id, setTimeout(() => void commit(), UNDO_MS));

      toast(`Deleted “${title}”`, {
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => {
            const timer = timers.current.get(id);
            if (!timer) return; // already deleted
            clearTimeout(timer);
            timers.current.delete(id);
            unhide(id);
            toast.success("Resume restored");
          },
        },
      });
    },
    [onRemoved, unhide],
  );

  // Leaving the dashboard (in-app navigation): delete now, without refreshing the old page.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const [id, timer] of pending) {
        clearTimeout(timer);
        void deleteResume(id, { refresh: false }).catch(() => undefined);
      }
      pending.clear();
    };
  }, []);

  const value = useMemo(() => ({ hidden, remove }), [hidden, remove]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
