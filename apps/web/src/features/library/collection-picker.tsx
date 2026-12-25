"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Notice } from "@/components/notice";
import { Star } from "@/components/star";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { idle } from "@/lib/action-state";
import { getCollectionChoices, saveCollection, setInCollection, type CollectionChoice } from "./actions";
import { useLibrary } from "./library-provider";

type Product = { id: string; title: string };

export function CollectionPicker({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const t = useTranslations("collections");
  return (
    <Dialog open={product !== null} onClose={onClose} title={t("pickTitle")}>
      {product && <Picker key={product.id} product={product} onClose={onClose} />}
    </Dialog>
  );
}

function Picker({ product, onClose }: { product: Product; onClose: () => void }) {
  const t = useTranslations();
  const { mark, refreshLists } = useLibrary();
  const [choices, setChoices] = useState<CollectionChoice[] | "loading" | "failed">("loading");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "danger" | "success"; text: string } | null>(null);

  useEffect(() => {
    let current = true;
    getCollectionChoices(product.id)
      .catch(() => null)
      .then((result) => current && setChoices(result ?? "failed"));
    return () => {
      current = false;
    };
  }, [product.id]);

  async function toggle(choice: { id: string; name: string }, include: boolean) {
    if (busy) return;
    setBusy(choice.id);
    setMessage(null);
    const stored = await setInCollection(choice.id, product.id, include).catch(() => false);
    setBusy(null);
    if (!stored) {
      setMessage({ tone: "danger", text: t("errors.generic") });
      return;
    }
    if (include) mark(product.id, true);
    setChoices((current) => {
      const list = Array.isArray(current) ? current : [];
      return list.some((item) => item.id === choice.id)
        ? list.map((item) => (item.id === choice.id ? { ...item, included: include } : item))
        : [{ ...choice, included: include }, ...list];
    });
    setMessage({ tone: "success", text: t(include ? "collections.added" : "collections.removed", { name: `\u2068${choice.name}\u2069` }) });
    refreshLists();
  }

  const [state, create, creating] = useActionState(async (previous: typeof idle, form: FormData) => {
    const result = await saveCollection(previous, form);
    if (result.id) await toggle({ id: result.id, name: String(form.get("name")).trim() }, true);
    return result;
  }, idle);
  const nameError = state.fieldErrors?.name;

  return (
    <div className="space-y-5">
      <p className="text-text-muted [overflow-wrap:anywhere]"><bdi>{product.title}</bdi></p>
      {choices === "loading" && <p role="status" className="text-text-muted">{t("common.loading")}</p>}
      {choices === "failed" && <Notice tone="danger">{t("errors.generic")}</Notice>}
      {Array.isArray(choices) && choices.length > 0 && (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto border-y border-line">
          {choices.map((choice) => (
            <li key={choice.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={choice.included}
                aria-disabled={busy !== null}
                onClick={() => toggle(choice, !choice.included)}
                className="flex min-h-13 w-full items-center justify-between gap-4 py-2 text-start font-medium hover:bg-surface-muted"
              >
                <bdi className="min-w-0 truncate">{choice.name}</bdi>
                <span className={choice.included ? "text-brand" : "text-control"}><Star lit={choice.included} className="size-5" /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form action={create} className="space-y-3" noValidate>
        <TextField
          label={t("collections.newName")}
          name="name"
          maxLength={60}
          placeholder={t("collections.namePlaceholder")}
          defaultValue={state.values?.name}
          error={nameError && t(`errors.${nameError}`)}
        />
        <SubmitButton variant="secondary" aria-disabled={creating}>{t("collections.createAndAdd")}</SubmitButton>
      </form>
      {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <Button className="w-full" onClick={onClose}>{t("common.done")}</Button>
    </div>
  );
}
