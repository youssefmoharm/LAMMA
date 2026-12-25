"use client";

import { useState } from "react";
import { useLibrary } from "./library-provider";

/** An on/off state shown at once, and put back if it could not be stored. */
export function useMark(id: string, initial: boolean) {
  const { marks, mark } = useLibrary();
  const [pending, setPending] = useState(false);
  const on = marks[id] ?? initial;

  async function set<T>(next: boolean, store: () => Promise<T>, succeeded: (result: T) => boolean): Promise<T | null> {
    if (pending) return null;
    setPending(true);
    mark(id, next);
    const result = await store().catch(() => null);
    const stored = result !== null && succeeded(result);
    if (!stored) mark(id, !next);
    setPending(false);
    return stored ? result : null;
  }
  return { on, pending, set };
}
