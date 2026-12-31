"use client";

import { useEffect } from "react";
import { markSeen } from "./actions";

/** In the browser, so that loading the page ahead of time marks nothing. They stay marked as new until the next visit. */
export function MarkSeen({ ids }: { ids: string[] }) {
  const list = ids.join();
  useEffect(() => {
    if (list) void markSeen(list.split(",")).catch(() => undefined);
  }, [list]);
  return null;
}
