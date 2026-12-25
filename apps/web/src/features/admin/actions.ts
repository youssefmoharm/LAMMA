"use server";

import type { Json } from "@lamma/core/database";
import { brandSchema, categorySchema, emailSchema, fieldErrors, productSchema } from "@lamma/core/validation";
import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { ErrorKey, FormState } from "@/lib/action-state";
import { imageType } from "@/lib/image-type";
import { createClient } from "@/lib/supabase/server";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const on = (form: FormData, name: string) => form.get(name) === "on";
const list = (form: FormData, name: string) => form.getAll(name).map(String);
/** Text fields as typed, to refill the form after a failure. */
const typed = (form: FormData) =>
  Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string"));

const invalid = (error: z.ZodError, form: FormData): FormState => ({
  status: "error",
  fieldErrors: fieldErrors(error) as Record<string, ErrorKey>,
  values: typed(form),
});

/** Turns a refusal from the database into words. The role check happens there. */
function refusal(error: { code: string; hint?: string }, form: FormData, duplicateField: string): FormState {
  const values = typed(form);
  if (error.code === "23505") return { status: "error", fieldErrors: { [duplicateField]: "duplicate" }, values };
  if (error.hint === "check_required") return { status: "error", fieldErrors: { checkedNow: "checkRequired" }, values };
  if (error.hint === "last_admin") return { status: "error", formError: "lastAdmin", values };
  if (error.code === "P0002") return { status: "error", formError: "noAccount", values };
  console.error("Admin change refused", { code: error.code });
  return { status: "error", formError: "generic", values };
}

const maxLogoBytes = 2 * 1024 * 1024;

export async function saveBrand(_: FormState, form: FormData): Promise<FormState> {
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
  const supabase = await createClient();
  const bucket = supabase.storage.from("brand-logos");

  let current: string | null = null;
  if (brand.id) {
    const { data, error } = await supabase.from("brands").select("logo_path").eq("id", brand.id).maybeSingle();
    if (error || !data) return { status: "error", formError: "generic", values: typed(form) };
    current = data.logo_path;
  }
  let logo = on(form, "removeLogo") ? null : current;
  const file = form.get("logo");
  if (file instanceof File && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = imageType(bytes);
    if (!type || file.size > maxLogoBytes) return { status: "error", fieldErrors: { logo: "image" }, values: typed(form) };
    logo = `${crypto.randomUUID()}.${type.extension}`;
    const { error } = await bucket.upload(logo, bytes, { contentType: type.mime, cacheControl: "31536000" });
    if (error) return { status: "error", formError: "generic", values: typed(form) };
  }

  const { error } = await supabase.rpc("admin_save_brand", {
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
      logo_path: logo,
      category_ids: brand.categoryIds,
    } satisfies Json,
  });
  if (error) {
    if (logo && logo !== current) await bucket.remove([logo]);
    return refusal(error, form, /website_domain/.test(error.message) ? "websiteUrl" : "slug");
  }
  if (current && current !== logo) await bucket.remove([current]);
  return redirect({ href: { pathname: "/admin/brands", query: { saved: "1" } }, locale: await getLocale() });
}

export async function saveProductRecord(_: FormState, form: FormData): Promise<FormState> {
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
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_product", {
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
    } satisfies Json,
  });
  if (error) return refusal(error, form, "url");
  return redirect({ href: { pathname: "/admin/products", query: { saved: "1" } }, locale: await getLocale() });
}

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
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
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_category", {
    p: {
      id: category.id,
      slug: category.slug,
      name_en: category.nameEn,
      name_ar: category.nameAr,
      sort_order: category.sortOrder,
      is_interest: category.isInterest,
    },
  });
  if (error) return refusal(error, form, "slug");
  refresh();
  return { status: "success" };
}

const roleChange = z.object({ email: emailSchema, role: z.enum(["moderator", "admin"]) });

export async function changeRole(_: FormState, form: FormData): Promise<FormState> {
  const parsed = roleChange.safeParse({ email: text(form, "email"), role: text(form, "role") });
  if (!parsed.success) return invalid(parsed.error, form);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_role", {
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_grant: text(form, "change") !== "revoke",
  });
  if (error) return refusal(error, form, "email");
  refresh();
  return { status: "success" };
}
