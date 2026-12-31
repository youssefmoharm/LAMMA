import "server-only";
import type { Functions } from "@lamma/database/types";
import { attempt } from "@/lib/database";
import { call } from "@/lib/session";

/** Counts a link against the shopper's limit, before it is read. Returns the submission's id, or null once the limit is reached. */
export async function beginSubmission(args: Functions["begin_submission"]["args"]): Promise<string | null> {
  const { data, error } = await attempt(call("begin_submission", args));
  if (error && error.hint !== "rate_limit") throw error;
  return data ?? null;
}
