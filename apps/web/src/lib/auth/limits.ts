import "server-only";
import { createHmac } from "node:crypto";
import { sql } from "kysely";
import { headers } from "next/headers";
import { database } from "@/lib/database";
import { env } from "@/lib/env";

const minute = 60;
const hour = 60 * minute;

type Limit = { key: string; max: number; seconds: number };

/** Keys are hashed with the app's secret, so the table holds no addresses. */
const limit = (max: number, seconds: number, ...parts: string[]): Limit => ({
  key: createHmac("sha256", env.authSecret).update(JSON.stringify(parts)).digest("base64url"),
  max,
  seconds,
});

/**
 * The visitor's network, as reported by the host. Vercel overwrites this header,
 * so a visitor cannot choose it. One home holds a whole IPv6 /64.
 */
async function network(): Promise<string> {
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const [v4] = /\d+(?:\.\d+){3}$/.exec(address) ?? [];
  return v4 ?? address.split("::")[0]!.split(":").slice(0, 4).join(":");
}

/** Counts one more try against every limit. False once any of them is used up. */
async function take(limits: Limit[]): Promise<boolean> {
  const tries = limits.map(({ key, seconds }) => sql`(${key}, 1, now() + ${seconds} * interval '1 second')`);
  const { rows } = await sql<{ key: string; count: number }>`
    insert into accounts.attempts as tried (key, count, resets_at) values ${sql.join(tries)}
    on conflict (key) do update set
      count = case when tried.resets_at <= now() then 1 else tried.count + 1 end,
      resets_at = case when tried.resets_at <= now() then excluded.resets_at else tried.resets_at end
    returning key, count`.execute(database);
  return rows.every((row) => row.count <= limits.find(({ key }) => key === row.key)!.max);
}

// Many people share one address on a phone network, so those limits are wide.
const guesses = async (email: string) => [
  limit(10, 15 * minute, "guess", email, await network()),
  limit(100, hour, "guess", email),
];

/** Before a shared link's picture is fetched from its shop and drawn. Caches answer most requests. */
export async function mayDrawShareImage(): Promise<boolean> {
  return take([limit(300, 10 * minute, "share images", await network())]);
}

/** Before checking a password. */
export async function mayGuess(email: string): Promise<boolean> {
  return take([...(await guesses(email)), limit(300, 15 * minute, "guesses", await network())]);
}

/** After a correct password. */
export async function forgetGuesses(email: string): Promise<void> {
  const keys = (await guesses(email)).map(({ key }) => key);
  await sql`delete from accounts.attempts where key in (${sql.join(keys)})`.execute(database);
}

/** Before anything that sends an email, whether or not the address has an account. */
export async function mayEmail(email: string): Promise<boolean> {
  return take([limit(5, hour, "email", email), limit(60, hour, "emails", await network())]);
}
