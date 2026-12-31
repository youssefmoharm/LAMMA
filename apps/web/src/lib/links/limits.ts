import "server-only";
import { limit, minute, network, take } from "@/lib/limits";

/** Also how long a refused browser is told to wait. */
export const photoWindow = 10 * minute;

/**
 * Before a photo is fetched from its shop and redrawn. A long page of new
 * photos fits several times over. Pass null for someone who is not signed in.
 */
export async function mayLoadPhoto(userId: string | null): Promise<boolean> {
  const everyone = limit(3000, photoWindow, "photos", await network());
  return take(userId ? [limit(600, photoWindow, "photos", "person", userId), everyone] : [everyone]);
}

/** Before reading a link that `begin_submission` does not count: a photo's, or a short one. */
export async function mayReadLink(userId: string): Promise<boolean> {
  return take([limit(30, 10 * minute, "links", userId)]);
}
