"use client";

import { useTranslations } from "next-intl";
import { ClipboardPaste } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/button";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { useForm } from "@/lib/use-form";
import { addBrand, addLink } from "./actions";

type Props = {
  kind: "product" | "brand";
  link?: string;
  shared?: boolean;
  /** Choosing LAMMA in the share sheet was the decision, so nothing is left to press. */
  auto?: boolean;
};

const never = () => () => {};

/** One field for the link, a button that fills it from the clipboard, and what to do with it. */
export function LinkForm({ kind, link = "", shared = false, auto = false }: Props) {
  const t = useTranslations();
  const { state, form, error } = useForm(kind === "brand" ? addBrand : addLink);
  const ref = useRef<HTMLFormElement>(null);
  const sent = useRef(false);
  const [refused, setRefused] = useState(false);
  const canPaste = useSyncExternalStore(never, () => typeof navigator.clipboard?.readText === "function", () => false);
  useEffect(() => {
    if (!auto || sent.current) return;
    sent.current = true;
    ref.current?.requestSubmit();
  }, [auto]);

  const paste = async () => {
    const field = ref.current?.elements.namedItem("link") as HTMLInputElement;
    const copied = await navigator.clipboard.readText().catch(() => "");
    setRefused(!copied);
    if (!copied) return field.focus();
    field.value = copied.slice(0, 3000);
    if (kind === "brand") return ref.current?.requestSubmit();
    ref.current?.querySelector<HTMLButtonElement>('button[value="brand"]')?.focus();
  };

  return (
    <form {...form} ref={ref} className="space-y-4">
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
      {refused && <Notice tone="neutral">{t("add.pasteFailed")}</Notice>}
      {kind === "brand" ? (
        <div className="flex flex-wrap gap-3">
          <SubmitButton className="min-h-12 max-sm:w-full">{t("add.brandRead")}</SubmitButton>
          {canPaste && <PasteButton onPaste={paste}>{t("add.paste")}</PasteButton>}
        </div>
      ) : (
        <>
          {canPaste && !link && <PasteButton onPaste={paste}>{t("add.pasteLink")}</PasteButton>}
          <div role="group" aria-label={t("add.what")} className="grid gap-3 sm:grid-cols-2">
            <SubmitButton name="as" value="brand" className="min-h-14">{t("add.wholeBrand")}</SubmitButton>
            <SubmitButton name="as" value="product" variant="secondary" className="min-h-14">{t("add.oneProduct")}</SubmitButton>
          </div>
        </>
      )}
      <Progress />
    </form>
  );
}

function PasteButton({ onPaste, children }: { onPaste: () => void; children: string }) {
  const { pending } = useFormStatus();
  return (
    <Button variant="secondary" className="min-h-12 max-sm:w-full" aria-disabled={pending} onClick={() => !pending && onPaste()}>
      <ClipboardPaste className="size-4" aria-hidden="true" />
      {children}
    </Button>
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
