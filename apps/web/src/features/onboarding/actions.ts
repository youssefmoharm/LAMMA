"use server";

import { idListSchema } from "@lamma/core/validation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import type { FormState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";

/**
 * Finishes, skips or edits onboarding. The database applies everything in one
 * transaction, so a failure never leaves half the choices stored.
 */
export async function saveChoices(_: FormState, form: FormData): Promise<FormState> {
  const skipped = form.get("intent") === "skip";
  const interests = idListSchema.safeParse(skipped ? [] : form.getAll("interest"));
  const brands = idListSchema.safeParse(skipped ? [] : form.getAll("brand"));
  if (!interests.success || !brands.success) return { status: "error", formError: "generic" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_onboarding", {
    p_category_ids: interests.data,
    p_brand_ids: brands.data,
  });
  if (error) {
    console.error("Onboarding failed", { code: error.code });
    return { status: "error", formError: "generic" };
  }
  if (form.get("return") === "settings") return redirect({ href: "/settings", locale: await getLocale() });
  return { status: "success" };
}
