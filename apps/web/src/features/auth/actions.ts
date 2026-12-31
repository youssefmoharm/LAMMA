"use server";

import { emailSchema, newPasswordSchema, signInSchema, signUpSchema } from "@lamma/core/validation";
import { isAPIError } from "better-auth/api";
import { verifyJWT } from "better-auth/crypto";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect as redirectExternal } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { ErrorKey } from "@/lib/action-state";
import { auth } from "@/lib/auth";
import { forgetUnconfirmed, openedHere, rememberNewAccount, rememberNext, tidy } from "@/lib/auth/accounts";
import { forgetGuesses, mayEmail, mayGuess } from "@/lib/auth/limits";
import { env } from "@/lib/env";
import { failed, formAction, invalid, text, wrong } from "@/lib/form";
import { canSendEmail } from "@/lib/mail";
import { safeNext } from "@/lib/safe-next";
import { getSession } from "@/lib/session";

/** Returns the library's reason for saying no, or null. Anything that broke is thrown on. */
async function refusal(work: Promise<unknown>): Promise<string | null> {
  try {
    await work;
    return null;
  } catch (error) {
    if (!isAPIError(error) || error.statusCode >= 500) throw error;
    return error.body?.code ?? "UNKNOWN";
  }
}

/** Why no email can go out right now, or null. A try only counts when one could. */
async function emailProblem(email: string): Promise<ErrorKey | null> {
  if (!(await canSendEmail())) return "emailDown";
  return (await mayEmail(email)) ? null : "emailLimit";
}

export const signUp = formAction(async (form) => {
  const parsed = signUpSchema.safeParse({
    displayName: text(form, "displayName"),
    email: text(form, "email"),
    password: text(form, "password"),
  });
  if (!parsed.success) return invalid(parsed.error, form);
  const { displayName: name, email, password } = parsed.data;
  const problem = await emailProblem(email);
  if (problem) return failed(form, problem);
  await forgetUnconfirmed(email);
  const { user } = await auth.api.signUpEmail({ body: { name, email, password, locale: await getLocale() } });
  await rememberNewAccount(user.id);
  if (form.has("next")) await rememberNext(safeNext(form.get("next")));
  // The same reply whether or not the address is taken, so that this form
  // cannot be used to find out who has an account.
  return { status: "success", values: { email } };
});

export const resendConfirmation = formAction(async (form) => {
  const parsed = z.object({ email: emailSchema }).safeParse({ email: text(form, "email") });
  if (!parsed.success) return invalid(parsed.error, form);
  const problem = await emailProblem(parsed.data.email);
  if (problem) return failed(form, problem);
  await auth.api.sendVerificationEmail({ body: parsed.data });
  return { status: "success" };
});

/**
 * Confirms the address, then signs in if the account was opened in this very
 * browser. Anywhere else the password is still needed: a stranger may have
 * opened the account, and would go on knowing the way in.
 */
export async function confirmEmail(form: FormData): Promise<void> {
  const locale = await getLocale();
  const token = text(form, "token");
  const link = await verifyJWT<{ userId?: string }>(token, env.authSecret);
  if (!link?.userId || (await refusal(auth.api.verifyEmail({ query: { token } })))) {
    return redirect({ href: "/confirm", locale });
  }
  if (!(await openedHere(link.userId))) {
    return redirect({ href: { pathname: "/sign-in", query: { confirmed: "1" } }, locale });
  }
  await auth.api.startSession({ body: { userId: link.userId }, headers: await headers() });
  return redirect({ href: "/onboarding", locale });
}

export const signIn = formAction(async (form) => {
  const parsed = signInSchema.safeParse({ email: text(form, "email"), password: text(form, "password") });
  if (!parsed.success) return invalid(parsed.error, form);
  const { email } = parsed.data;
  if (!(await mayGuess(email))) return failed(form, "rateLimit");
  const reason = await refusal(auth.api.signInEmail({ body: parsed.data, headers: await headers() }));
  if (reason === "EMAIL_NOT_VERIFIED") return { status: "error", values: { email, unconfirmed: "true" } };
  if (reason) return failed(form, "credentials");
  await forgetGuesses(email);
  after(tidy);
  return redirect({ href: safeNext(form.get("next")), locale: await getLocale() });
});

export async function signInWithGoogle(form: FormData): Promise<void> {
  const locale = await getLocale();
  if (!env.google) return redirect({ href: "/sign-in?error=oauth", locale });
  const page = (path: string) => new URL(`/${locale}${path}`, env.siteUrl).toString();
  const { url } = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: page(safeNext(form.get("next"))), errorCallbackURL: page("/sign-in") },
    headers: await headers(),
  });
  redirectExternal(url!);
}

export const requestPasswordReset = formAction(async (form) => {
  const parsed = z.object({ email: emailSchema }).safeParse({ email: text(form, "email") });
  if (!parsed.success) return invalid(parsed.error, form);
  const problem = await emailProblem(parsed.data.email);
  if (problem) return failed(form, problem);
  await auth.api.requestPasswordReset({ body: parsed.data });
  return { status: "success", values: parsed.data };
});

/** Spends a reset link. The library signs every device out, and this one is signed in again. */
export const resetPassword = formAction(async (form) => {
  const parsed = z.object({ password: newPasswordSchema }).safeParse({ password: text(form, "password") });
  if (!parsed.success) return invalid(parsed.error, form);
  const locale = await getLocale();
  const reason = await refusal(auth.api.resetPassword({ body: { token: text(form, "token"), newPassword: parsed.data.password } }));
  return redirect({ href: reason ? "/reset-password" : "/home", locale });
});

const passwordChange = z
  .object({ currentPassword: z.string(), password: newPasswordSchema })
  .refine((form) => form.password !== form.currentPassword, { path: ["password"], message: "passwordSame" });

/** From settings. An account opened with Google has no password yet, and gets its first one here. */
export const changePassword = formAction(async (form) => {
  const parsed = passwordChange.safeParse({ currentPassword: text(form, "currentPassword"), password: text(form, "password") });
  if (!parsed.success) return invalid(parsed.error, form);
  const session = await getSession();
  if (!session) return failed(form, "generic");
  const { currentPassword, password: newPassword } = parsed.data;
  // Whoever picks up an unlocked phone could otherwise go on guessing here.
  if (!(await mayGuess(session.user.email))) return failed(form, "rateLimit");
  const request = { headers: await headers() };
  if (form.has("currentPassword")) {
    const reason = await refusal(auth.api.changePassword({ ...request, body: { currentPassword, newPassword, revokeOtherSessions: true } }));
    if (reason) return reason === "INVALID_PASSWORD" ? wrong(form, "currentPassword", "passwordCurrent") : failed(form, "generic");
  } else {
    if (await refusal(auth.api.setPassword({ ...request, body: { newPassword } }))) return failed(form, "generic");
    await auth.api.revokeOtherSessions(request);
  }
  await forgetGuesses(session.user.email);
  return { status: "success" };
});

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  return redirect({ href: "/", locale: await getLocale() });
}
