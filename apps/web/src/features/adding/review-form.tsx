"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Notice } from "@/components/notice";
import { SelectField } from "@/components/select-field";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import type { Option } from "@/features/catalogue";
import { ProductImage } from "@/features/products/product-image";
import { useForm } from "@/lib/use-form";
import { addPhoto, saveSubmission, submitBrand } from "./actions";

const currencies = ["EGP", "USD", "EUR", "GBP", "SAR", "AED"];

export type ReviewFields = { title: string; brand: string; price: string; currency: string; categoryId: string; photo: string };

type Props = {
  id: string;
  fields: ReviewFields;
  photoCount: number;
  brands: string[];
  categories: Option[];
  collections: Option[];
  isEdit: boolean;
};

export function ReviewForm({ id, fields, photoCount, brands, categories, collections, isEdit }: Props) {
  const t = useTranslations();
  const { state, form, error } = useForm(saveSubmission);
  const [title, setTitle] = useState(fields.title);
  const listId = useId();
  const value = (name: keyof ReviewFields | "collectionId") => state.values?.[name] ?? (name === "collectionId" ? "" : fields[name]);
  const field = (name: keyof ReviewFields) => ({ name, defaultValue: value(name), error: error(name) });
  const codes = currencies.includes(fields.currency) ? currencies : [fields.currency, ...currencies];
  return (
    <form {...form} className="grid gap-10 md:grid-cols-2 lg:grid-cols-[5fr_6fr] lg:gap-16">
      <input type="hidden" name="id" value={id} />
      <PhotoPicker submissionId={id} count={photoCount} initial={fields.photo} title={title} />
      <div className="space-y-6">
        <TextField {...field("title")} label={t("review.name")} maxLength={300} onChange={(event) => setTitle(event.target.value)} />
        <div>
          <TextField {...field("brand")} label={t("review.brand")} hint={t("review.optional")} maxLength={120} list={listId} autoComplete="off" />
          <datalist id={listId}>{brands.map((name) => <option key={name} value={name} />)}</datalist>
        </div>
        <div className="grid grid-cols-[1fr_8rem] items-start gap-4">
          <TextField {...field("price")} inputMode="decimal" dir="ltr" autoComplete="off" label={t("review.price")} hint={t("review.priceHint")} />
          <SelectField {...field("currency")} label={t("review.currency")} options={codes.map((code) => ({ value: code, label: code }))} />
        </div>
        <SelectField {...field("categoryId")} label={t("review.category")} options={[{ value: "", label: t("review.noCategory") }, ...categories]} />
        {collections.length > 0 && (
          <SelectField name="collectionId" defaultValue={value("collectionId")} label={t("review.collection")} options={[{ value: "", label: t("review.noCollection") }, ...collections]} />
        )}
        {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
        <SubmitButton className="min-h-12 w-full">{t(isEdit ? "review.update" : "review.save")}</SubmitButton>
        <p className="text-sm text-text-muted">{t("review.private")}</p>
      </div>
    </form>
  );
}

function PhotoPicker({ submissionId, count, initial, title }: { submissionId: string; count: number; initial: string; title: string }) {
  const t = useTranslations();
  const [total, setTotal] = useState(count);
  const [chosen, setChosen] = useState(initial);
  const [link, setLink] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const photo = (index: string) => (index === "" ? null : `found-${submissionId}-${index}`);

  const add = () => startCheck(async () => {
    setProblem(null);
    const result = await addPhoto(submissionId, link).catch(() => ({ error: "generic" as const }));
    if ("error" in result) return setProblem(t(`errors.${result.error}`));
    setTotal(result.index + 1);
    setChosen(String(result.index));
    setLink("");
  });

  return (
    <div>
      <div className="aspect-4/5 overflow-hidden rounded-sm bg-surface-muted">
        <ProductImage key={chosen} photo={photo(chosen)} alt={title} sizes="(min-width: 48rem) 45vw, 100vw" eager />
      </div>
      <fieldset className="mt-4">
        <legend className="mb-2 text-sm font-semibold">{t("review.photo")}</legend>
        <div className="grid grid-cols-5 gap-3">
          {[...Array.from({ length: total }, (_, index) => String(index)), ""].map((index) => (
            <label key={index || "none"} className="relative block aspect-4/5 overflow-hidden rounded-sm bg-surface-muted has-checked:outline-2 has-checked:outline-offset-2 has-checked:outline-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-focus">
              <input
                type="radio"
                name="photo"
                value={index}
                checked={chosen === index}
                onChange={() => setChosen(index)}
                className="absolute inset-0 z-10 size-full cursor-pointer appearance-none outline-none"
                aria-label={index ? t("products.photo", { number: String(Number(index) + 1), total: String(total) }) : t("review.noPhoto")}
              />
              {index ? <ProductImage photo={photo(index)} sizes="8rem" compact /> : <span aria-hidden="true" className="grid size-full place-items-center p-1 text-center text-xs font-medium">{t("review.noPhoto")}</span>}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-3">
        <TextField
          name="photoLink"
          inputMode="url"
          dir="ltr"
          autoComplete="off"
          placeholder="https://"
          label={t("review.photoLink")}
          value={link}
          onChange={(event) => setLink(event.target.value)}
          onKeyDown={(event) => {
            // Enter here means "use this photo", not "save the product".
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (link && !checking) add();
          }}
        />
        <Button variant="secondary" className="min-h-12" aria-disabled={checking || !link} onClick={() => link && !checking && add()}>{t("review.usePhoto")}</Button>
      </div>
      <div className="mt-2 min-h-6 text-sm">
        {checking && <p role="status" className="text-text-muted">{t("review.checkingPhoto")}</p>}
        {problem && <p role="alert" className="font-medium text-danger">{problem}</p>}
      </div>
    </div>
  );
}

export function BrandReviewForm({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const { state, form, error } = useForm(submitBrand);
  return (
    <form {...form} className="max-w-xl space-y-6">
      <input type="hidden" name="id" value={id} />
      <TextField name="name" label={t("review.brandName")} hint={t("review.brandNameHint")} maxLength={120} defaultValue={state.values?.name ?? name} error={error("name")} />
      {state.formError && <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>}
      <SubmitButton className="min-h-12 max-sm:w-full">{t("review.sendBrand")}</SubmitButton>
      <p className="text-text-muted">{t("review.brandNext")}</p>
    </form>
  );
}
