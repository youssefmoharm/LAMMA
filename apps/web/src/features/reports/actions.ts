"use server";

import { reportSchema } from "@lamma/core/validation";
import type { FormState } from "@/lib/action-state";
import { invalid, text, typed } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export async function sendReport(_: FormState, form: FormData): Promise<FormState> {
  const parsed = reportSchema.safeParse({ kind: text(form, "kind"), id: text(form, "id"), reason: text(form, "reason"), details: text(form, "details") });
  if (!parsed.success) return invalid(parsed.error, form);
  const { kind, id, reason, details } = parsed.data;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const { error } = await supabase.from("reports").insert({
    reporter_id: data?.claims.sub, reason, details, ...(kind === "brand" ? { brand_id: id } : { product_id: id }),
  });
  // Already reported and still open: staff have it, which is what was asked.
  if (error && error.code !== "23505") {
    console.error("Report not stored", { code: error.code });
    return { status: "error", formError: "generic", values: typed(form) };
  }
  return { status: "success" };
}
