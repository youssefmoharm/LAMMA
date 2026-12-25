import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export type Viewer = {
  id: string;
  email: string | null;
  displayName: string | null;
  username: string | null;
  avatarPath: string | null;
  onboarded: boolean;
};

/** The signed-in shopper, verified once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select("id, display_name, username, avatar_path, onboarded_at")
    .eq("id", data.claims.sub)
    .maybeSingle();
  if (error) throw new Error("Could not load the profile", { cause: error });
  // A valid token for a deleted account has no profile.
  if (!profile) return null;
  return {
    id: profile.id,
    email: data.claims.email ?? null,
    displayName: profile.display_name,
    username: profile.username,
    avatarPath: profile.avatar_path,
    onboarded: profile.onboarded_at !== null,
  };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  // `expired` stops the proxy from sending a still-valid token of a deleted
  // account straight back here.
  if (!viewer) {
    return redirect({ href: { pathname: "/sign-in", query: { expired: "1" } }, locale: await getLocale() });
  }
  return viewer;
}
