"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/react";
import { useParams, usePathname } from "next/navigation";
import { useCallback } from "react";
import { routePattern } from "@/lib/route-pattern";

/**
 * Counts visits with the host's own counter, which sets no cookie. It hears
 * the pattern of a page and never its address. See lib/route-pattern.ts.
 */
export function VisitCounter() {
  const pathname = usePathname();
  const pattern = routePattern(pathname, useParams());
  const beforeSend = useCallback(
    // Staff at work are not visitors.
    (event: BeforeSendEvent) => (/^\/\w+\/admin(\/|$)/.test(pattern) ? null : { ...event, url: `${location.origin}${pattern}` }),
    [pattern],
  );
  // The key makes two products in a row two visits, though their pattern is the same.
  return <Analytics key={pathname} framework="next" route={pattern} path={pattern} beforeSend={beforeSend} />;
}
