"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextArea } from "@/components/text-area";
import { useLibrary } from "@/features/library/library-provider";
import { useForm } from "@/lib/use-form";
import { sendReport } from "./actions";

type Props = { kind: "product" | "brand"; id: string };
const reasons = ["wrong_info", "broken_link", "counterfeit", "inappropriate", "other"] as const;

export function ReportButton(props: Props) {
  const t = useTranslations("report");
  const { invite } = useLibrary();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => (invite ? invite() : setOpen(true))} className="inline-flex min-h-11 items-center text-sm text-text-muted underline decoration-line decoration-2 underline-offset-4 hover:text-text">{t("open")}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("title")}><ReportForm {...props} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}

function ReportForm({ kind, id, onDone }: Props & { onDone: () => void }) {
  const t = useTranslations();
  const { state, form, error } = useForm(sendReport);
  const errorId = useId();
  if (state.status === "success") {
    return (
      <div className="space-y-6">
        <Notice tone="success">{t("report.sent")}</Notice>
        <Button className="w-full" autoFocus onClick={onDone}>{t("common.done")}</Button>
      </div>
    );
  }
  const problem = error("reason");
  return (
    <form {...form} className="space-y-5">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <fieldset aria-describedby={problem ? errorId : undefined}>
        <legend className="mb-1.5 text-sm font-semibold">{t("report.reason")}</legend>
        {reasons.map((reason) => (
          <label key={reason} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="reason" value={reason} defaultChecked={state.values?.reason === reason} className="size-5 shrink-0 accent-brand" />
            <span>{t(`report.${reason}`)}</span>
          </label>
        ))}
        {problem && <p id={errorId} className="text-sm font-medium text-danger">{problem}</p>}
      </fieldset>
      <TextArea name="details" dir="auto" rows={3} maxLength={1000} label={t("report.details")} defaultValue={state.values?.details} error={error("details")} />
      {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
      <SubmitButton className="w-full">{t("report.send")}</SubmitButton>
    </form>
  );
}
