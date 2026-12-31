import "server-only";
import { sql } from "kysely";
import { cookies } from "next/headers";
import { database } from "@/lib/database";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";

/**
 * Removes a sign-up that was never confirmed. Anyone can type an address that
 * is not theirs, and must not still hold a password to it once its owner joins.
 */
export async function forgetUnconfirmed(email: string): Promise<void> {
  await sql`delete from accounts.users where email = ${email.toLowerCase()} and not email_verified`.execute(database);
}

export async function markConfirmed(userId: string): Promise<void> {
  await sql`update accounts.users set email_verified = true where id = ${userId} and not email_verified`.execute(database);
}

/**
 * Deletes an account and everything personal with it, in one transaction. The
 * database decides what that is, in triggers on `accounts.users`. The last
 * administrator is refused.
 */
export async function removeAccount(userId: string): Promise<"removed" | "last_admin"> {
  try {
    await sql`delete from accounts.users where id = ${userId}`.execute(database);
    return "removed";
  } catch (error) {
    if ((error as { hint?: string }).hint === "last_admin") return "last_admin";
    throw error;
  }
}

/** Clears what has run out. Nothing reads these rows any more. */
export async function tidy(): Promise<void> {
  await sql`delete from accounts.sessions where expires_at < now()`.execute(database);
  await sql`delete from accounts.attempts where resets_at < now()`.execute(database);
}

const newAccount = "lamma.new_account";
const nextPage = "lamma.next";

const forAnHour = { httpOnly: true, sameSite: "lax", secure: env.siteUrl.startsWith("https://"), maxAge: 60 * 60 } as const;

/** Where to go once the account is ready. The confirmation email comes between the two, so the address can't carry it. */
export async function rememberNext(path: string): Promise<void> {
  (await cookies()).set(nextPage, path, forAnHour);
}

/** The page remembered in this browser, checked again because a cookie can be edited. Once. */
export async function takeNext(): Promise<string> {
  const store = await cookies();
  const path = safeNext(store.get(nextPage)?.value);
  store.delete(nextPage);
  return path;
}

/** Remembers, in this browser, which account was just opened here. See `confirmEmail`. */
export async function rememberNewAccount(userId: string): Promise<void> {
  (await cookies()).set(newAccount, userId, forAnHour);
}

/** Whether the account was opened in this browser. True once. */
export async function openedHere(userId: string): Promise<boolean> {
  const store = await cookies();
  const here = store.get(newAccount)?.value === userId;
  if (here) store.delete(newAccount);
  return here;
}
