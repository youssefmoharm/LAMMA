"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { useForm } from "@/lib/use-form";
import { addBrand, addLink } from "./actions";

type Props = { kind: "product" | "brand"; link?: string; shared?: boolean };

/** One field for the link. Pressing the button is what sends LAMMA to the page, also for a shared link. */
export function LinkForm({ kind, link = "", shared = false }: Props) {
  const t = useTranslations();
  const { state, form, error } = useForm(kind === "brand" ? addBrand : addLink);
  return (
    <form {...form} className="space-y-4">
      <input type="hidden" name="channel" value={shared ? "web_share" : "paste"} />
      <TextField
        name="link"
        // Not type="url": people paste a whole message around the link.
        type="text"
        inputMode="url"
        dir="ltr"
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        maxLength={3000}
        placeholder="https://"
        label={t(kind === "brand" ? "add.brandLink" : "add.link")}
        hint={t(kind === "brand" ? "add.brandLinkHint" : "add.linkHint")}
        defaultValue={state.values?.link ?? link}
        error={error("link")}
      />
      {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
      <SubmitButton className="min-h-12 max-sm:w-full">{t(kind === "brand" ? "add.brandRead" : "add.read")}</SubmitButton>
      <Progress />
    </form>
  );
}

function Progress() {
  const { pending } = useFormStatus();
  const t = useTranslations("add");
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (pending) ref.current?.scrollIntoView({ block: "nearest" });
  }, [pending]);
  return <p ref={ref} role="status" className="min-h-6 text-text-muted">{pending && t("reading")}</p>;
}
