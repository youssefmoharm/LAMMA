"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Returns whether the change was stored. The button shows nothing it can't back up. */
export async function setFollowing(brandId: string, follow: boolean): Promise<boolean> {
  if (!z.uuid().safeParse(brandId).success || typeof follow !== "boolean") return false;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return false;
  const row = { user_id: data.claims.sub, brand_id: brandId };
  const { error } = follow
    ? await supabase.from("user_followed_brands").upsert(row, { ignoreDuplicates: true })
    : await supabase.from("user_followed_brands").delete().match(row);
  if (error) {
    console.error("Follow change failed", { code: error.code });
    return false;
  }
  refresh();
  return true;
}
