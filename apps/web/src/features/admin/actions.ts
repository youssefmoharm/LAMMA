"use server";

import { brandSchema, categorySchema, emailSchema, productSchema } from "@lamma/core/validation";
import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { getAdminProduct, getRoles } from "@/features/admin/data";
import { attempt } from "@/lib/database";
import { failed, formAction, invalid, text, wrong } from "@/lib/form";
import type { FailureReason } from "@/lib/links/safe-fetch";
import { call } from "@/lib/session";
import { isPlausible, readCurrentOffer } from "@/lib/stores/current-offer";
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

// Reviewing: small decisions about what is already on LAMMA

const id = z.uuid();

export async function reviewBrand(form: FormData): Promise<void> {
  const parsed = z.object({ id, decision: z.enum(["verified", "held"]) }).safeParse({ id: text(form, "id"), decision: text(form, "decision") });
  if (!parsed.success) return;
  await call("admin_review_brand", { p_brand: parsed.data.id, p_decision: parsed.data.decision });
  refresh();
}

/** `keep` is the product that stays, or "both" when they are not the same one. */
export async function settlePair(form: FormData): Promise<void> {
  const parsed = z.object({ first: id, second: id, keep: z.union([id, z.literal("both")]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const { first, second, keep } = parsed.data;
  if (keep === "both") await call("admin_keep_both", { p_one: first, p_other: second });
  else if (keep === first || keep === second) await call("admin_merge_products", { p_keep: keep, p_drop: keep === first ? second : first });
  refresh();
}

type Money = { amount: number; currency: string };
export type PriceCheck =
  | { outcome: "same" | "noPrice" }
  | { outcome: "changed"; now: Money }
  /** Read, but too far from the last price to record without a person agreeing. */
  | { outcome: "odd"; now: Money }
  | { outcome: "failed"; reason: FailureReason | "generic" };

/** Reads one product's price from its store, and records it. `agreed` is the odd price that a person confirmed. */
export async function checkPrice(productId: string, agreed: number | null = null): Promise<PriceCheck> {
  if (!id.safeParse(productId).success || (await getRoles()).length === 0) return { outcome: "failed", reason: "generic" };
  try {
    const product = await getAdminProduct(productId);
    if (!product) return { outcome: "failed", reason: "generic" };
    const offer = await readCurrentOffer(product.product_url, await getLocale());
    if ("failure" in offer) return { outcome: "failed", reason: offer.failure };
    const now = offer.price !== null && offer.currency !== null ? { amount: offer.price, currency: offer.currency } : null;
    if (now && now.amount !== agreed && !isPlausible({ price: product.price, currency: product.currency_code }, offer)) return { outcome: "odd", now };
    await call("admin_record_reading", {
      p_product: productId, p_price: offer.price, p_original: offer.original, p_currency: offer.currency, p_availability: offer.availability,
    });
    if (!now) return { outcome: "noPrice" };
    return now.amount === product.price && now.currency === product.currency_code ? { outcome: "same" } : { outcome: "changed", now };
  } catch (error) {
    console.error("Price not checked", (error as Error).stack);
    return { outcome: "failed", reason: "generic" };
  }
}

/** Takes a product off LAMMA once its page is gone. Whoever saved it keeps it. */
export async function archiveProduct(productId: string): Promise<boolean> {
  if (!id.safeParse(productId).success) return false;
  const { error } = await attempt(call("admin_archive_product", { p_product: productId }));
  return !error;
}
