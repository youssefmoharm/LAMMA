"use server";

import { locales, type Locale } from "@lamma/core/locales";
import { profileSchema } from "@lamma/core/validation";
import { refresh } from "next/cache";
import { attempt, runAs } from "@/lib/database";
import { failed, formAction, invalid, text, wrong } from "@/lib/form";
import { getUserId } from "@/lib/session";
import { maxUploadBytes, redraw, uploaded } from "@/lib/uploads";

export const updateProfile = formAction(async (form) => {
  const parsed = profileSchema.safeParse({ displayName: text(form, "displayName"), username: text(form, "username") });
  if (!parsed.success) return invalid(parsed.error, form);
  const { displayName, username } = parsed.data;
  const userId = await getUserId();
  if (!userId) return failed(form, "generic");
  const { error } = await attempt(
    runAs(userId, (db) => db.updateTable("user_profiles").set({ display_name: displayName, username }).where("id", "=", userId).execute()),
  );
  // Somebody else already has this username.
  if (error?.code === "23505") return wrong(form, "username", "usernameTaken");
  if (error) throw error;
  refresh();
  return { status: "success", values: { displayName: displayName ?? "", username: username ?? "" } };
});

export const updateAvatar = formAction(async (form) => {
  const userId = await getUserId();
  if (!userId) return failed(form, "generic");
  if (form.get("intent") === "remove") {
    await runAs(userId, (db) => db.deleteFrom("user_avatars").where("user_id", "=", userId).execute());
  } else {
    const file = uploaded(form, "photo");
    if (file && file.size > maxUploadBytes) return failed(form, "avatarSize");
    const photo = file && (await redraw(file, "avatar"));
    if (!photo) return failed(form, "avatarType");
    await runAs(userId, (db) =>
      db
        .insertInto("user_avatars")
        .values({ user_id: userId, photo })
        // The new row's id comes along, so the photo gets a new address.
        .onConflict((conflict) => conflict.column("user_id").doUpdateSet((eb) => ({ id: eb.ref("excluded.id"), photo: eb.ref("excluded.photo") })))
        .execute(),
    );
  }
  refresh();
  return { status: "success" };
});

export const updateNotifications = formAction(async (form) => {
  const userId = await getUserId();
  if (!userId) return failed(form, "generic");
  const on = (name: string) => form.get(name) === "on";
  await runAs(userId, (db) =>
    db
      .updateTable("user_preferences")
      .set({
        notify_new_products: on("newProducts"),
        notify_price_changes: on("priceChanges"),
        notify_availability: on("availability"),
        notify_promotions: on("promotions"),
      })
      .where("user_id", "=", userId)
      .execute(),
  );
  refresh();
  return { status: "success" };
});

/** Keeps the language last chosen, for messages that are not an answer to a page. The page itself follows the URL. */
export async function rememberLocale(locale: Locale): Promise<void> {
  const userId = await getUserId();
  if (!userId || !locales.includes(locale)) return;
  await runAs(userId, (db) => db.updateTable("user_profiles").set({ locale }).where("id", "=", userId).execute());
}
