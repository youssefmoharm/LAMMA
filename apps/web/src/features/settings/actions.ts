"use server";

import { locales, type Locale } from "@lamma/core/locales";
import { fieldErrors, profileSchema } from "@lamma/core/validation";
import { refresh } from "next/cache";
import type { ErrorKey, FormState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/viewer";
import { imageType } from "@/lib/image-type";

const failed: FormState = { status: "error", formError: "generic" };
const maxAvatarBytes = 2 * 1024 * 1024;

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) return failed;
  const values = {
    displayName: String(form.get("displayName") ?? ""),
    username: String(form.get("username") ?? ""),
  };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) as Record<string, ErrorKey>, values };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_profiles")
    .update({ display_name: parsed.data.displayName, username: parsed.data.username })
    .eq("id", viewer.id);
  // 23505: someone else already has this username.
  if (error?.code === "23505") return { status: "error", fieldErrors: { username: "usernameTaken" }, values };
  if (error) return { ...failed, values };
  refresh();
  return { status: "success", values };
}

export async function updateAvatar(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) return failed;
  const supabase = await createClient();
  const bucket = supabase.storage.from("avatars");

  let path: string | null = null;
  if (form.get("intent") !== "remove") {
    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0) return { status: "error", formError: "avatarType" };
    if (file.size > maxAvatarBytes) return { status: "error", formError: "avatarSize" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = imageType(bytes);
    if (!type) return { status: "error", formError: "avatarType" };
    path = `${viewer.id}/${crypto.randomUUID()}.${type.extension}`;
    const { error } = await bucket.upload(path, bytes, { contentType: type.mime });
    if (error) return failed;
  }

  const { error } = await supabase.from("user_profiles").update({ avatar_path: path }).eq("id", viewer.id);
  if (error) {
    if (path) await bucket.remove([path]);
    return failed;
  }
  if (viewer.avatarPath) await bucket.remove([viewer.avatarPath]);
  refresh();
  return { status: "success" };
}

export async function updateNotifications(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) return failed;
  const on = (name: string) => form.get(name) === "on";
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_preferences")
    .update({
      notify_new_products: on("newProducts"),
      notify_price_changes: on("priceChanges"),
      notify_availability: on("availability"),
      notify_promotions: on("promotions"),
    })
    .eq("user_id", viewer.id);
  if (error) return failed;
  refresh();
  return { status: "success" };
}

/** Keeps emails in the language last chosen. The page itself follows the URL. */
export async function rememberLocale(locale: Locale): Promise<void> {
  const viewer = await getViewer();
  if (!viewer || !locales.includes(locale)) return;
  const supabase = await createClient();
  await Promise.all([
    supabase.from("user_profiles").update({ locale }).eq("id", viewer.id),
    supabase.auth.updateUser({ data: { locale } }),
  ]);
}
