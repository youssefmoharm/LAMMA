"use server";

import { z } from "zod";
import { mayRecord } from "@/lib/auth/limits";
import { attempt, runAs } from "@/lib/database";
import { getUserId } from "@/lib/session";

const input = z.tuple([z.uuid(), z.enum(["view", "outbound_click"])]);

/** Activity that shapes this shopper's own feed. Losing one is harmless, so nothing waits for it. */
export async function recordEvent(...args: z.infer<typeof input>): Promise<void> {
  const parsed = input.safeParse(args);
  const userId = await getUserId();
  if (!parsed.success || !userId) return;
  const [productId, event] = parsed.data;
  if (!(await mayRecord(userId, event))) return;
  await attempt(runAs(userId, (db) => db.insertInto("product_events").values({ user_id: userId, product_id: productId, event }).execute()));
}
