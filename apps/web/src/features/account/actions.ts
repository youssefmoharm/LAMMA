"use server";

import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect as redirectExternal } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import type { FormState } from "@/lib/action-state";
import { auth } from "@/lib/auth";
import { removeAccount } from "@/lib/auth/accounts";
import { checkPassword, getProof } from "@/lib/auth/proof";
import { env } from "@/lib/env";
import { failed, formAction, text, wrong } from "@/lib/form";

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

/** What is wrong with the password in this form, or null. */
async function passwordProblem(form: FormData, email: string): Promise<FormState | null> {
  const password = text(form, "password");
  if (!password) return wrong(form, "password", "required");
  const answer = await checkPassword(email, password);
  if (answer === "too_many") return failed(form, "rateLimit");
  return answer === "wrong" ? wrong(form, "password", "passwordCurrent") : null;
}

/** Deletes the account for good, once its owner has said so and proved who they are. */
export const deleteAccount = formAction(async (form) => {
  const proof = await getProof();
  if (!proof) return failed(form, "signInAgain");
  const { user, needs } = proof;
  if (form.get("understood") !== "on") return wrong(form, "understood", "understood");
  if (needs === "password") {
    const problem = await passwordProblem(form, user.email);
    if (problem) return problem;
  } else if (needs !== "none") {
    return failed(form, "signInAgain");
  }
  if ((await removeAccount(user.id)) === "last_admin") return failed(form, "lastAdmin");
  // The session is gone already. This clears its cookies here.
  await auth.api.signOut({ headers: await headers() });
  return redirect({ href: "/account-deleted", locale: await getLocale() });
});
