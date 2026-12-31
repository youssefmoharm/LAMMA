"use client";

import { useParams, usePathname } from "next/navigation";
import { useEffect } from "react";
import { routePattern } from "@/lib/route-pattern";

/** Tells the server that this page broke here. What broke on the server is already counted there, and has a digest. */
export function useReportFailure(error: Error & { digest?: string }) {
  const route = routePattern(usePathname(), useParams());
  useEffect(() => {
    if (error.digest) return;
    const body = JSON.stringify({ message: `${error.name}: ${error.message}`.slice(0, 500), route });
    void fetch("/api/failures", { method: "POST", body, keepalive: true }).catch(() => undefined);
  }, [error, route]);
}
