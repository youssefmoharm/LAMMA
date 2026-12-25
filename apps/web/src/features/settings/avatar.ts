import "server-only";
import { createClient } from "@/lib/supabase/server";

/** A short-lived link to a private photo, or null when there is none. */
export async function getAvatarUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}
