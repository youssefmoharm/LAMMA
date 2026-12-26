"use server";

import { reportSchema } from "@lamma/core/validation";
import { attempt, runAs } from "@/lib/database";
import { formAction, invalid, text } from "@/lib/form";
import { getUserId } from "@/lib/session";

export const sendReport = formAction(async (form) => {
  const parsed = reportSchema.safeParse({ kind: text(form, "kind"), id: text(form, "id"), reason: text(form, "reason"), details: text(form, "details") });
  if (!parsed.success) return invalid(parsed.error, form);
  const { kind, id, reason, details } = parsed.data;
  const userId = await getUserId();
  const { error } = await attempt(
    runAs(userId, (db) =>
      db
        .insertInto("reports")
        .values({ reporter_id: userId, reason, details, ...(kind === "brand" ? { brand_id: id } : { product_id: id }) })
        .execute(),
    ),
  );
  // Already reported and still open: staff have it, which is what was asked.
  if (error && error.code !== "23505") throw error;
  return { status: "success" };
});
