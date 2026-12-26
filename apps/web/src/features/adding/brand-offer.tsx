"use client";

import { useTranslations } from "next-intl";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { useForm } from "@/lib/use-form";
import { addBrand } from "./actions";

/** Follows the shop a page belongs to, without looking for its address. */
export function BrandOffer({ store }: { store: string }) {
  const t = useTranslations();
  const { state, form, error } = useForm(addBrand);
  const problem = error("link") ?? (state.formError && t(`errors.${state.formError}`));
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="link" value={`https://${store}/`} />
      <p className="text-text-muted">{t("productPage.brandOffer")}</p>
      <SubmitButton variant="secondary">{t("productPage.addBrand", { store: `\u2068${store}\u2069` })}</SubmitButton>
      {problem && <Notice tone="danger">{problem}</Notice>}
    </form>
  );
}
