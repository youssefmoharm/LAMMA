import "server-only";
// Counts tries. What is limited, and how much, is decided beside each feature.
import { createHmac } from "node:crypto";
import { sql } from "kysely";
import { headers } from "next/headers";
import { database } from "@/lib/database";
import { env } from "@/lib/env";

export const minute = 60;
export const hour = 60 * minute;

/** At most `max` tries in this many seconds. */
export type Limit = { key: string; max: number; seconds: number };

/** Keys are hashed with the app's secret, so the table holds no addresses. */
export const limit = (max: number, seconds: number, ...parts: string[]): Limit => ({
  key: createHmac("sha256", env.authSecret).update(JSON.stringify(parts)).digest("base64url"),
  max,
  seconds,
});

/**
 * The visitor's network, as reported by the host. Vercel overwrites this header,
 * so a visitor cannot choose it. One home holds a whole IPv6 /64.
 */
export async function network(): Promise<string> {
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const [v4] = /\d+(?:\.\d+){3}$/.exec(address) ?? [];
  return v4 ?? address.split("::")[0]!.split(":").slice(0, 4).join(":");
}

/** Counts one more try against every limit. False once any of them is used up. */
export async function take(limits: Limit[]): Promise<boolean> {
  const tries = limits.map(({ key, seconds }) => sql`(${key}, 1, now() + ${seconds} * interval '1 second')`);
  const { rows } = await sql<{ key: string; count: number }>`
    insert into accounts.attempts as tried (key, count, resets_at) values ${sql.join(tries)}
    on conflict (key) do update set
      count = case when tried.resets_at <= now() then 1 else tried.count + 1 end,
      resets_at = case when tried.resets_at <= now() then excluded.resets_at else tried.resets_at end
    returning key, count`.execute(database);
  return rows.every((row) => row.count <= limits.find(({ key }) => key === row.key)!.max);
}

/** Starts these limits again from nothing. */
export async function forget(limits: Limit[]): Promise<void> {
  await sql`delete from accounts.attempts where key in (${sql.join(limits.map(({ key }) => key))})`.execute(database);
}
