import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { getSession } from "./session";
import { runAs } from "./database";

export type Viewer = {
  id: string;
  email: string;
  displayName: string | null;
  username: string | null;
  avatarUrl: string | null;
  onboarded: boolean;
  /** Price alerts not opened yet. */
  newAlerts: number;
};

/** The signed-in shopper, read once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await getSession();
  if (!session) return null;
  const { id, email } = session.user;
  const profile = await runAs(id, (db) =>
    db
      .selectFrom("user_profiles as profile")
      .leftJoin("user_avatars as avatar", "avatar.user_id", "profile.id")
      .select((eb) => [
        "profile.display_name", "profile.username", "profile.onboarded_at", "avatar.id as avatar_id",
        eb
          .selectFrom("notifications as alert")
          // As on the page itself: no longer saved, no longer shown.
          .innerJoin("saved_products as saved", (join) =>
            join.onRef("saved.product_id", "=", "alert.product_id").onRef("saved.user_id", "=", "alert.user_id"))
          .select((count) => count.fn.countAll<number>().as("count"))
          .whereRef("alert.user_id", "=", "profile.id")
          .where("alert.type", "=", "price_change")
          .where("alert.read_at", "is", null)
          .as("new_alerts"),
      ])
      .where("profile.id", "=", id)
      .executeTakeFirst(),
  );
  // The browser's copy of a session can outlive a deleted account by a few minutes.
  if (!profile) return null;
  return {
    id,
    email,
    displayName: profile.display_name,
    username: profile.username,
    avatarUrl: profile.avatar_id && `/photo/avatar-${profile.avatar_id}`,
    onboarded: profile.onboarded_at !== null,
    newAlerts: profile.new_alerts ?? 0,
  };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  // `expired` stops the proxy from sending that browser straight back here.
  if (!viewer) {
    return redirect({ href: { pathname: "/sign-in", query: { expired: "1" } }, locale: await getLocale() });
  }
  return viewer;
}
