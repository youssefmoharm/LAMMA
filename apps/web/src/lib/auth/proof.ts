import "server-only";
import { headers } from "next/headers";
import { env } from "@/lib/env";
import { auth } from "./index";
import { forgetGuesses, mayGuess } from "./limits";
import { refusal } from "./refusal";

/** How long after signing in somebody without a password still counts as having just proved who they are. */
const recent = 10 * 60_000;

/**
 * What it takes to be sure who this is, before a step that cannot be undone:
 * their password, nothing more because they just signed in, Google again, or a
 * password they have yet to add.
 */
export type Proof = "password" | "none" | "google" | "add-password";

export async function hasPassword(): Promise<boolean> {
  const logins = await auth.api.listUserAccounts({ headers: await headers() });
  return logins.some((login) => login.providerId === "credential");
}

/**
 * Who is signed in and what they still have to prove. Asks the database, because
 * a device signed out elsewhere keeps its cookie for a few minutes.
 */
export async function getProof() {
  const session = await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
  if (!session) return null;
  const { user, session: { createdAt } } = session;
  const needs: Proof = (await hasPassword()) ? "password"
    : Date.now() - createdAt.getTime() < recent ? "none"
    : env.google ? "google" : "add-password";
  return { user, needs };
}

/** Checks the password of whoever is signed in, counting tries as signing in does. */
export async function checkPassword(email: string, password: string): Promise<"right" | "wrong" | "too_many"> {
  if (!(await mayGuess(email))) return "too_many";
  if (await refusal(auth.api.verifyPassword({ body: { password }, headers: await headers() }))) return "wrong";
  await forgetGuesses(email);
  return "right";
}
