import type { Instrumentation } from "next";

/** Next.js reports here whatever breaks while it answers a request. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, { routePath, routeType }) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // A page left open since an older version, or a robot guessing. Nothing is broken.
  if (error instanceof Error && error.message.startsWith("Failed to find Server Action")) return;
  const { recordFailure } = await import("@/lib/failures/record");
  const place = routeType === "render" ? "page" : routeType === "action" ? "form" : "server";
  // The pattern of the page only. The request holds its real address, which may be private.
  recordFailure({ place, route: routePath, error });
};
