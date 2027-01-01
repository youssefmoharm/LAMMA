"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { ButtonLink } from "@/components/button";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { useForm } from "@/lib/use-form";
import { deleteAccount } from "./actions";

export function DeleteAccountForm({ email, asksPassword }: { email: string; asksPassword: boolean }) {
  const t = useTranslations();
  const { state, form, error } = useForm(deleteAccount);
  const id = useId();
  const unticked = error("understood");
  return (
    <form {...form} className="space-y-6">
      <div>
        <label className="flex min-h-11 items-start gap-3 py-2">
          <input
            type="checkbox"
            name="understood"
            aria-invalid={unticked ? true : undefined}
            aria-describedby={unticked && `${id}-error`}
            className="mt-1 size-5 shrink-0 accent-brand"
          />
          <span className="min-w-0 [overflow-wrap:anywhere]">{t("deletion.understood", { email: `\u2068${email}\u2069` })}</span>
        </label>
        {unticked && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">{unticked}</p>}
      </div>
      {asksPassword && (
        <TextField label={t("auth.currentPassword")} name="password" type="password" autoComplete="current-password" required error={error("password")} />
      )}
      {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <SubmitButton variant="danger">{t("deletion.submit")}</SubmitButton>
        <ButtonLink href="/settings" variant="secondary">{t("common.cancel")}</ButtonLink>
      </div>
    </form>
  );
}
