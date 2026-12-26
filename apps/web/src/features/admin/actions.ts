"use server";

import { brandSchema, categorySchema, emailSchema, productSchema } from "@lamma/core/validation";
import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { attempt } from "@/lib/database";
import { failed, formAction, invalid, text, wrong } from "@/lib/form";
import { call } from "@/lib/session";
import { maxUploadBytes, redraw, uploaded } from "@/lib/uploads";

// The database checks the role of whoever is asking, on every one of these.

const on = (form: FormData, name: string) => form.get(name) === "on";
const list = (form: FormData, name: string) => form.getAll(name).map(String);
/** PostgreSQL's code for a second row where only one may exist. */
const duplicate = "23505";

export const saveBrand = formAction(async (form) => {
  const parsed = brandSchema.safeParse({
    id: text(form, "id") || null,
    name: text(form, "name"),
    nameAr: text(form, "nameAr"),
    slug: text(form, "slug"),
    websiteUrl: text(form, "websiteUrl"),
    descriptionEn: text(form, "descriptionEn"),
    descriptionAr: text(form, "descriptionAr"),
    origin: text(form, "origin"),
    status: text(form, "status"),
    verified: on(form, "verified"),
    featured: on(form, "featured"),
    categoryIds: list(form, "categoryIds"),
  });
  if (!parsed.success) return invalid(parsed.error, form);
  const brand = parsed.data;
  const file = uploaded(form, "logo");
  const logo = file && file.size <= maxUploadBytes ? await redraw(file, "logo") : null;
  if (file && !logo) return wrong(form, "logo", "image");
  const { error } = await attempt(
    call("admin_save_brand", {
      p: {
        id: brand.id,
        name: brand.name,
        name_ar: brand.nameAr,
        slug: brand.slug,
        website_url: brand.websiteUrl,
        website_domain: brand.domain,
        description_en: brand.descriptionEn,
        description_ar: brand.descriptionAr,
        origin_country_code: brand.origin,
        status: brand.status,
        verification: brand.verified ? "verified" : "unverified",
        is_featured: brand.featured,
        is_listed: on(form, "listed"),
        remove_logo: on(form, "removeLogo"),
        category_ids: brand.categoryIds,
      },
      p_logo: logo,
    }),
  );
  if (error?.code === duplicate) return wrong(form, error.constraint?.includes("website_domain") ? "websiteUrl" : "slug", "duplicate");
  if (error) throw error;
  return redirect({ href: { pathname: "/admin/brands", query: { saved: "1" } }, locale: await getLocale() });
});

export const saveProductRecord = formAction(async (form) => {
  const parsed = productSchema.safeParse({
    id: text(form, "id") || null,
    url: text(form, "url"),
    title: text(form, "title"),
    description: text(form, "description"),
    brandId: text(form, "brandId"),
    merchantName: text(form, "merchantName"),
    price: text(form, "price"),
    originalPrice: text(form, "originalPrice"),
    currency: text(form, "currency"),
    availability: text(form, "availability"),
    checkedNow: on(form, "checkedNow"),
    images: text(form, "images"),
    releasedOn: text(form, "releasedOn"),
    status: text(form, "status"),
    featured: on(form, "featured"),
    categoryIds: list(form, "categoryIds"),
  });
  if (!parsed.success) return invalid(parsed.error, form);
  const product = parsed.data;
  const { error } = await attempt(
    call("admin_save_product", {
      p: {
        id: product.id,
        product_url: product.productUrl,
        canonical_url: product.canonicalUrl,
        merchant_name: product.merchantName,
        merchant_domain: product.merchantDomain,
        brand_id: product.brandId,
        title: product.title,
        description: product.description,
        price: product.price,
        original_price: product.originalPrice,
        currency_code: product.currency,
        availability: product.availability,
        checked_now: product.checkedNow,
        released_at: product.releasedOn,
        status: product.status,
        is_featured: product.featured,
        category_ids: product.categoryIds,
        image_urls: product.images,
      },
    }),
  );
  if (error?.code === duplicate) return wrong(form, "url", "duplicate");
  if (error?.hint === "check_required") return wrong(form, "checkedNow", "checkRequired");
  if (error) throw error;
  return redirect({ href: { pathname: "/admin/products", query: { saved: "1" } }, locale: await getLocale() });
});

export const saveCategory = formAction(async (form) => {
  const parsed = categorySchema.safeParse({
    id: text(form, "id") || null,
    slug: text(form, "slug"),
    nameEn: text(form, "nameEn"),
    nameAr: text(form, "nameAr"),
    sortOrder: text(form, "sortOrder"),
    isInterest: on(form, "isInterest"),
  });
  if (!parsed.success) return invalid(parsed.error, form);
  const category = parsed.data;
  const { error } = await attempt(
    call("admin_save_category", {
      p: {
        id: category.id,
        slug: category.slug,
        name_en: category.nameEn,
        name_ar: category.nameAr,
        sort_order: category.sortOrder,
        is_interest: category.isInterest,
      },
    }),
  );
  if (error?.code === duplicate) return wrong(form, "slug", "duplicate");
  if (error) throw error;
  refresh();
  return { status: "success" };
});

/** Closes a report once staff have dealt with it. */
export async function resolveReport(form: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(form, "id"));
  if (!id.success) return;
  await call("admin_resolve_report", { p_id: id.data });
  refresh();
}

const roleChange = z.object({ email: emailSchema, role: z.enum(["moderator", "admin"]) });

export const changeRole = formAction(async (form) => {
  const parsed = roleChange.safeParse({ email: text(form, "email"), role: text(form, "role") });
  if (!parsed.success) return invalid(parsed.error, form);
  const { email, role } = parsed.data;
  const { error } = await attempt(call("admin_set_role", { p_email: email, p_role: role, p_grant: text(form, "change") !== "revoke" }));
  if (error?.code === "P0002") return failed(form, "noAccount");
  if (error?.hint === "last_admin") return failed(form, "lastAdmin");
  if (error) throw error;
  refresh();
  return { status: "success" };
});
