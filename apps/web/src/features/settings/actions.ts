"use server";

import { locales, type Locale } from "@lamma/core/locales";
import { profileSchema } from "@lamma/core/validation";
import { getLocale } from "next-intl/server";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect as redirectExternal } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { auth, getProof, refusal } from "@/lib/auth";
import { removeAccount } from "@/lib/auth/accounts";
import { forgetGuesses, mayGuess } from "@/lib/auth/limits";
import { attempt, runAs } from "@/lib/database";
import { env } from "@/lib/env";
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

/** Asks Google again who this is, for an account without a password. Coming back starts a new session. */
export async function proveWithGoogle(): Promise<void> {
  const locale = await getLocale();
  const proof = await getProof();
  if (!proof || !env.google) return redirect({ href: "/settings", locale });
  const page = new URL(`/${locale}/settings/delete`, env.siteUrl).toString();
  const { url } = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: page, errorCallbackURL: page, loginHint: proof.user.email },
    headers: await headers(),
  });
  redirectExternal(url!);
}

/** Deletes the account for good, once its owner has said so and proved who they are. */
export const deleteAccount = formAction(async (form) => {
  const proof = await getProof();
  if (!proof) return failed(form, "signInAgain");
  const { user, hasPassword, justSignedIn } = proof;
  if (form.get("understood") !== "on") return wrong(form, "understood", "understood");
  if (hasPassword) {
    const password = text(form, "password");
    if (!password) return wrong(form, "password", "required");
    if (!(await mayGuess(user.email))) return failed(form, "rateLimit");
    if (await refusal(auth.api.verifyPassword({ body: { password }, headers: await headers() }))) return wrong(form, "password", "passwordCurrent");
    await forgetGuesses(user.email);
  } else if (!justSignedIn) {
    return failed(form, "signInAgain");
  }
  if ((await removeAccount(user.id)) === "last_admin") return failed(form, "lastAdmin");
  // The session is gone already. This clears its cookies here.
  await auth.api.signOut({ headers: await headers() });
  return redirect({ href: "/account-deleted", locale: await getLocale() });
});
