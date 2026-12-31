"use server";

import { idListSchema } from "@lamma/core/validation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { takeNext } from "@/lib/auth/accounts";
import { failed, formAction } from "@/lib/form";
import { call } from "@/lib/session";

/**
 * Finishes, skips or edits onboarding. The database applies everything in one
 * transaction, so a failure never leaves half the choices stored.
 */
export const saveChoices = formAction(async (form) => {
  const skipped = form.get("intent") === "skip";
  const interests = idListSchema.safeParse(skipped ? [] : form.getAll("interest"));
  const brands = idListSchema.safeParse(skipped ? [] : form.getAll("brand"));
  if (!interests.success || !brands.success) return failed(form, "generic");
  await call("complete_onboarding", { p_category_ids: interests.data, p_brand_ids: brands.data });
  if (form.get("return") === "settings") return redirect({ href: "/settings", locale: await getLocale() });
  return { status: "success", values: { next: await takeNext() } };
});
