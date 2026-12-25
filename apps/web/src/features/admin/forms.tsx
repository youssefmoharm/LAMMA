"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Notice } from "@/components/notice";
import { SelectField } from "@/components/select-field";
import { SubmitButton } from "@/components/submit-button";
import { TextArea } from "@/components/text-area";
import { TextField } from "@/components/text-field";
import type { Category, Option } from "@/features/catalogue";
import { idle, type FormState } from "@/lib/action-state";
import { changeRole, saveBrand, saveCategory, saveProductRecord } from "./actions";

function useForm(action: (state: FormState, form: FormData) => Promise<FormState>) {
  const t = useTranslations("errors");
  const [state, submit] = useActionState(action, idle);
  const error = (name: string) => {
    const key = state.fieldErrors?.[name];
    return key && t(key);
  };
  // React clears a form after its action, which would also untick every box
  // when something needs correcting. Cancelling the reset keeps it all.
  const form = { action: submit, noValidate: true, onReset: (event: FormEvent) => event.preventDefault() };
  return { state, form, error };
}

function Outcome({ state }: { state: FormState }) {
  const t = useTranslations();
  if (state.formError) return <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>;
  if (state.status === "success") return <Notice tone="success">{t("admin.saved")}</Notice>;
  return null;
}

function Check({ label, hint, error, ...input }: { label: string; hint?: string; error?: string; name: string; value?: string; defaultChecked?: boolean }) {
  const id = useId();
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" {...input} aria-describedby={error || hint ? id : undefined} className="size-5 shrink-0 accent-brand" />
        <span>{label}</span>
      </label>
      {(error || hint) && (
        <div id={id} className="text-sm">
          {error && <p className="font-medium text-danger">{error}</p>}
          {hint && <p className="text-text-muted">{hint}</p>}
        </div>
      )}
    </div>
  );
}

function Categories({ all, chosen }: { all: Category[]; chosen: string[] }) {
  const t = useTranslations("admin");
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{t("categories")}</legend>
      <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
        {all.map((category) => <Check key={category.id} name="categoryIds" value={category.id} label={category.name} defaultChecked={chosen.includes(category.id)} />)}
      </div>
    </fieldset>
  );
}

function StatusField({ value }: { value: string }) {
  const t = useTranslations("admin");
  const options = (["pending", "published", "rejected", "archived"] as const).map((status) => ({ value: status, label: t(status) }));
  return <SelectField name="status" label={t("status")} defaultValue={value} options={options} />;
}

const Pair = ({ children }: { children: ReactNode }) => <div className="grid gap-5 sm:grid-cols-2">{children}</div>;

export type BrandFields = {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  websiteUrl: string;
  descriptionEn: string;
  descriptionAr: string;
  origin: string;
  status: string;
  verified: boolean;
  featured: boolean;
  hasLogo: boolean;
  categoryIds: string[];
};

export function BrandForm({ brand, categories, countries }: { brand: BrandFields; categories: Category[]; countries: Option[] }) {
  const t = useTranslations("admin");
  const { state, form, error } = useForm(saveBrand);
  const logoId = useId();
  const value = (name: Exclude<keyof BrandFields, "verified" | "featured" | "hasLogo" | "categoryIds">) => state.values?.[name] ?? brand[name];
  return (
    <form {...form} className="max-w-2xl space-y-6">
      <input type="hidden" name="id" value={brand.id} />
      <Pair>
        <TextField name="name" label={t("name")} defaultValue={value("name")} error={error("name")} />
        <TextField name="nameAr" label={t("nameAr")} hint={t("optional")} dir="rtl" lang="ar" defaultValue={value("nameAr")} error={error("nameAr")} />
        <TextField name="websiteUrl" type="url" dir="ltr" label={t("website")} placeholder="https://" defaultValue={value("websiteUrl")} error={error("websiteUrl")} />
        <TextField name="slug" dir="ltr" label={t("slug")} hint={t("slugHint")} defaultValue={value("slug")} error={error("slug")} />
      </Pair>
      <SelectField name="origin" label={t("origin")} defaultValue={value("origin")} options={[...countries, { value: "", label: t("originUnknown") }]} />
      <Pair>
        <TextArea name="descriptionEn" dir="ltr" lang="en" label={t("descriptionEn")} hint={t("descriptionHint")} defaultValue={value("descriptionEn")} error={error("descriptionEn")} />
        <TextArea name="descriptionAr" dir="rtl" lang="ar" label={t("descriptionAr")} defaultValue={value("descriptionAr")} error={error("descriptionAr")} />
      </Pair>
      <Categories all={categories} chosen={brand.categoryIds} />
      <div>
        <label htmlFor={logoId} className="mb-1.5 block text-sm font-semibold">{t("logo")}</label>
        <input id={logoId} type="file" name="logo" accept="image/jpeg,image/png,image/webp" aria-describedby={`${logoId}-hint`} className="block w-full min-w-0 text-sm" />
        {error("logo") && <p className="mt-1.5 text-sm font-medium text-danger">{error("logo")}</p>}
        <p id={`${logoId}-hint`} className="mt-1.5 text-sm text-text-muted">{t("logoHint")}</p>
        {brand.hasLogo && <Check name="removeLogo" label={t("removeLogo")} />}
      </div>
      <div>
        <Check name="verified" label={t("verified")} defaultChecked={brand.verified} />
        <Check name="featured" label={t("featured")} defaultChecked={brand.featured} />
      </div>
      <StatusField value={value("status")} />
      <Outcome state={state} />
      <SubmitButton>{t("save")}</SubmitButton>
    </form>
  );
}

export type ProductFields = {
  id: string;
  url: string;
  title: string;
  description: string;
  brandId: string;
  merchantName: string;
  price: string;
  originalPrice: string;
  currency: string;
  availability: string;
  images: string;
  releasedOn: string;
  status: string;
  featured: boolean;
  categoryIds: string[];
};

export function ProductForm({ product, categories, brands, lastChecked }: { product: ProductFields; categories: Category[]; brands: Option[]; lastChecked: string }) {
  const t = useTranslations("admin");
  const { state, form, error } = useForm(saveProductRecord);
  const value = (name: Exclude<keyof ProductFields, "featured" | "categoryIds">) => state.values?.[name] ?? product[name];
  const field = (name: Parameters<typeof value>[0]) => ({ name, defaultValue: value(name), error: error(name) });
  return (
    <form {...form} className="max-w-2xl space-y-6">
      <input type="hidden" name="id" value={product.id} />
      <TextField {...field("url")} type="url" dir="ltr" label={t("url")} hint={t("urlHint")} placeholder="https://" />
      <TextField {...field("title")} label={t("productTitle")} />
      <Pair>
        <SelectField {...field("brandId")} label={t("brand")} options={[{ value: "", label: t("noBrand") }, ...brands]} />
        <TextField {...field("merchantName")} label={t("merchant")} />
      </Pair>
      <fieldset className="space-y-5 border-y border-line py-6">
        <legend className="sr-only">{t("price")}</legend>
        <div className="grid gap-5 sm:grid-cols-3">
          <TextField {...field("price")} inputMode="decimal" dir="ltr" label={t("price")} hint={t("priceHint")} />
          <TextField {...field("originalPrice")} inputMode="decimal" dir="ltr" label={t("originalPrice")} hint={t("originalHint")} />
          <TextField {...field("currency")} dir="ltr" maxLength={3} label={t("currency")} />
        </div>
        <SelectField {...field("availability")} label={t("availability")} options={(["unknown", "in_stock", "out_of_stock"] as const).map((item) => ({ value: item, label: t(item) }))} />
        <div>
          <Check name="checkedNow" label={t("checked")} hint={t("checkedHint")} error={error("checkedNow")} />
          <p className="text-sm text-text-muted">{lastChecked}</p>
        </div>
      </fieldset>
      <TextArea {...field("images")} dir="ltr" label={t("images")} hint={t("imagesHint")} />
      <TextArea {...field("description")} dir="auto" label={t("description")} hint={t("descriptionHint")} />
      <Categories all={categories} chosen={product.categoryIds} />
      <Pair>
        <TextField {...field("releasedOn")} type="date" dir="ltr" label={t("released")} hint={t("releasedHint")} />
        <StatusField value={value("status")} />
      </Pair>
      <Check name="featured" label={t("featured")} defaultChecked={product.featured} />
      <Outcome state={state} />
      <SubmitButton>{t("save")}</SubmitButton>
    </form>
  );
}

export type CategoryFields = { id: string; slug: string; nameEn: string; nameAr: string; sortOrder: string; isInterest: boolean };

export function CategoryButton({ category }: { category?: CategoryFields }) {
  const t = useTranslations("admin");
  const [open, setOpen] = useState(false);
  const title = t(category ? "edit" : "newCategory");
  return (
    <>
      <Button variant={category ? "quiet" : "primary"} aria-haspopup="dialog" aria-label={category && `${title}: ${category.nameEn}`} onClick={() => setOpen(true)}>{title}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}><CategoryForm category={category} /></Dialog>
    </>
  );
}

function CategoryForm({ category }: { category?: CategoryFields }) {
  const t = useTranslations("admin");
  const { state, form, error } = useForm(saveCategory);
  const field = (name: Exclude<keyof CategoryFields, "id" | "isInterest">) => ({ name, defaultValue: state.values?.[name] ?? category?.[name], error: error(name) });
  return (
    <form {...form} className="space-y-5">
      <input type="hidden" name="id" value={category?.id ?? ""} />
      <TextField {...field("nameEn")} dir="ltr" lang="en" label={t("nameEn")} />
      <TextField {...field("nameAr")} dir="rtl" lang="ar" label={t("nameAr")} />
      <TextField {...field("slug")} dir="ltr" label={t("slug")} hint={t("slugFixed")} readOnly={Boolean(category)} />
      <TextField {...field("sortOrder")} dir="ltr" inputMode="numeric" label={t("sortOrder")} />
      <Check name="isInterest" label={t("isInterest")} defaultChecked={category?.isInterest} />
      <Outcome state={state} />
      <SubmitButton className="w-full">{t("save")}</SubmitButton>
    </form>
  );
}

export function GrantForm() {
  const t = useTranslations("admin");
  const { state, form, error } = useForm(changeRole);
  return (
    <form {...form} className="max-w-2xl space-y-5">
      <Pair>
        <TextField name="email" type="email" autoComplete="off" label={t("email")} defaultValue={state.values?.email} error={error("email")} />
        <SelectField name="role" label={t("role")} defaultValue={state.values?.role ?? "moderator"} options={(["moderator", "admin"] as const).map((role) => ({ value: role, label: t(role) }))} />
      </Pair>
      <p className="text-sm text-text-muted">{t("roleHint")}</p>
      <Outcome state={state} />
      <SubmitButton>{t("grant")}</SubmitButton>
    </form>
  );
}

export function RevokeButton({ email, role }: { email: string; role: "moderator" | "admin" }) {
  const t = useTranslations();
  const { state, form } = useForm(changeRole);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" aria-haspopup="dialog" aria-label={t("admin.revokeLabel", { role: t(`admin.${role}`), email })} onClick={() => setOpen(true)}>{t("admin.revoke")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("admin.confirmRevoke")}>
        <form {...form} className="space-y-5">
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="change" value="revoke" />
          <p className="text-text-muted [overflow-wrap:anywhere]">{t("admin.confirmRevokeText", { email: `\u2068${email}\u2069` })}</p>
          <Outcome state={state} />
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" autoFocus onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <SubmitButton variant="danger">{t("admin.revoke")}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
