import "server-only";
import { hour, limit, minute, take } from "@/lib/limits";

/** Before keeping an event. Visits to stores have room of their own, so that views cannot crowd them out. */
export async function mayRecord(userId: string, event: string): Promise<boolean> {
  return take([limit(100, 10 * minute, "events", event, userId), limit(500, 24 * hour, "events a day", event, userId)]);
}
