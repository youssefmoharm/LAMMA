"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const input = z.tuple([z.uuid(), z.enum(["view", "outbound_click"])]);

/** Activity that shapes this shopper's own feed. Losing one is harmless, so nothing waits for it. */
export async function recordEvent(...args: z.infer<typeof input>): Promise<void> {
  const parsed = input.safeParse(args);
  if (!parsed.success) return;
  const [productId, event] = parsed.data;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return;
  await supabase.from("product_events").insert({ user_id: data.claims.sub, product_id: productId, event });
}
