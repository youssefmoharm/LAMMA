"use server";

import {
  emailSchema,
  fieldErrors,
  newPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@lamma/core/validation";
import { getLocale } from "next-intl/server";
import { redirect as redirectExternal } from "next/navigation";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { ErrorKey, FormState } from "@/lib/action-state";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import { authFailure } from "./errors";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
const invalid = (error: z.ZodError, values: Record<string, string>): FormState => ({
  status: "error",
  fieldErrors: fieldErrors(error) as Record<string, ErrorKey>,
  values,
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const values = { displayName: text(form, "displayName"), email: text(form, "email") };
  const parsed = signUpSchema.safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return invalid(parsed.error, values);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { locale: await getLocale(), display_name: parsed.data.displayName } },
  });
  // The same reply whether or not the address is taken, so that this form
  // cannot be used to find out who has an account.
  if (error && error.code !== "user_already_exists") return authFailure(error, values);
  // Only when email confirmation is switched off in Supabase.
  if (data.session) return redirect({ href: "/onboarding", locale: await getLocale() });
  return { status: "success", values: { email: parsed.data.email } };
}

export async function resendConfirmation(_: FormState, form: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(text(form, "email"));
  if (!email.success) return invalid(email.error, {});
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: email.data });
  return error ? authFailure(error) : { status: "success" };
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = signInSchema.safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return invalid(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error?.code === "email_not_confirmed") {
    return { status: "error", values: { email: parsed.data.email, unconfirmed: "true" } };
  }
  if (error) return authFailure(error, values);
  return redirect({ href: safeNext(form.get("next")), locale: await getLocale() });
}

export async function signInWithGoogle(form: FormData): Promise<void> {
  const locale = await getLocale();
  const callback = new URL("/auth/callback", env.siteUrl);
  callback.searchParams.set("next", `/${locale}${safeNext(form.get("next"))}`);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });
  if (error || !data.url) return redirect({ href: "/sign-in?error=oauth", locale });
  redirectExternal(data.url);
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = z.object({ email: emailSchema }).safeParse(values);
  if (!parsed.success) return invalid(parsed.error, values);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email);
  if (error) return authFailure(error, values);
  return { status: "success", values: { email: parsed.data.email } };
}

/**
 * Spends a link from an email. This runs on a button press, not on page load,
 * because mail scanners open links and would use them up first.
 */
export async function confirmEmailLink(form: FormData): Promise<void> {
  const locale = await getLocale();
  const recovery = form.get("type") === "recovery";
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: text(form, "token_hash"),
    type: recovery ? "recovery" : "email",
  });
  if (error) {
    const type = recovery ? "recovery" : "email";
    return redirect({ href: { pathname: "/confirm", query: { type, expired: "1" } }, locale });
  }
  return redirect({ href: recovery ? "/reset-password" : "/onboarding", locale });
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ password: newPasswordSchema }).safeParse({ password: text(form, "password") });
  if (!parsed.success) return invalid(parsed.error, {});
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return authFailure(error);
  await supabase.auth.signOut({ scope: "others" });
  return redirect({ href: "/home", locale: await getLocale() });
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  return redirect({ href: "/", locale: await getLocale() });
}
