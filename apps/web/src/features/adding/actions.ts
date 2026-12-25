"use server";

import type { Database, Json } from "@lamma/core/database";
import { canonicalUrl, findLink, parsePublicUrl, siteDomain } from "@lamma/core/urls";
import { brandNameSchema, submissionSchema } from "@lamma/core/validation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { ErrorKey, FormState } from "@/lib/action-state";
import { invalid, text, typed } from "@/lib/form";
import type { Extracted } from "@/lib/links/extract";
import { fetchPhoto, resizePhoto } from "@/lib/links/photo";
import { readPage } from "@/lib/links/read-page";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { isSharedSite, isSocial } from "@/lib/links/sites";
import { createClient } from "@/lib/supabase/server";
import type { Gap } from "./data";

type Client = SupabaseClient<Database>;
type Status = Database["public"]["Enums"]["submission_status"];

const failed = (form: FormData, formError: ErrorKey): FormState => ({ status: "error", formError, values: typed(form) });

function refused(what: string, error: { code: string; hint?: string }, form: FormData): FormState {
  if (error.hint === "rate_limit") return failed(form, "linkLimit");
  console.error(what, { code: error.code });
  return failed(form, "generic");
}

/** Something this shopper can already open: published, or saved by them before. */
async function findKnown(supabase: Client, canonical: string): Promise<string | null> {
  const { data } = await supabase
    .from("products")
    .select("id, status, saved_products(custom_title)")
    .eq("canonical_url", canonical)
    .maybeSingle();
  return data && (data.status === "published" || data.saved_products.some((saved) => saved.custom_title)) ? data.id : null;
}

type Reading = { status: Status; gap: Gap | null; found: Extracted | null; canonical?: string; final?: string };

/** Reads the page once. Every outcome is an answer the review page can show. */
async function read(url: URL): Promise<Reading> {
  if (isSocial(url)) return { status: "unsupported", gap: "social", found: null };
  try {
    const page = await readPage(url);
    const { found } = page;
    const moved = siteDomain(page.url) !== siteDomain(url);
    const complete = found.title && found.images.length > 0 && found.price !== null;
    const gap: Gap | null = !found.title ? "no_details" : !found.isProduct ? "not_product" : complete ? null : "incomplete";
    return {
      status: gap === null ? "extracted" : gap === "no_details" ? "failed" : "partial",
      gap, found, canonical: page.canonical, final: moved ? page.url.toString() : undefined,
    };
  } catch (error) {
    if (!(error instanceof FetchFailure)) throw error;
    const unsupported = error.reason === "social" || error.reason === "robots";
    return { status: unsupported ? "unsupported" : "failed", gap: error.reason, found: null };
  }
}

const channel = z.enum(["paste", "web_share"]).catch("paste");

export async function addLink(_: FormState, form: FormData): Promise<FormState> {
  const url = parsePublicUrl(findLink(text(form, "link")));
  if (!url) return { status: "error", fieldErrors: { link: "link" }, values: typed(form) };
  const supabase = await createClient();
  const locale = await getLocale();
  const canonical = canonicalUrl(url);
  let known = await findKnown(supabase, canonical);
  if (!known) {
    const { data: id, error } = await supabase.rpc("begin_submission", {
      p_url: url.toString(), p_canonical: canonical, p_channel: channel.parse(form.get("channel")), p_kind: "product",
    });
    if (error) return refused("Link refused", error, form);
    const reading = await read(url);
    const { error: unfinished } = await supabase.rpc("finish_submission", {
      p_id: id, p_status: reading.status, p_reason: reading.gap ?? "", p_extracted: reading.found satisfies Json,
      p_canonical: reading.canonical, p_final: reading.final,
    });
    if (unfinished) return refused("Reading not stored", unfinished, form);
    // The page may have named an address LAMMA already knows.
    known = reading.canonical ? await findKnown(supabase, reading.canonical) : null;
    if (!known) return redirect({ href: `/add/${id}`, locale });
  }
  return redirect({ href: { pathname: `/product/${known}`, query: { from: "known" } }, locale });
}

export async function saveSubmission(_: FormState, form: FormData): Promise<FormState> {
  const names = ["id", "title", "brand", "price", "currency", "categoryId", "collectionId", "photo"] as const;
  const parsed = submissionSchema.safeParse(Object.fromEntries(names.map((name) => [name, text(form, name)])));
  if (!parsed.success) return invalid(parsed.error, form);
  const { id, currency, categoryId, collectionId, ...details } = parsed.data;
  const supabase = await createClient();
  const { data: productId, error } = await supabase.rpc("save_submission", {
    p_id: id,
    p: { ...details, currency_code: currency, category_id: categoryId, collection_id: collectionId } satisfies Json,
  });
  if (error) return refused("Link not saved", error, form);
  return redirect({ href: { pathname: `/product/${productId}`, query: { from: "added" } }, locale: await getLocale() });
}

/** Checks a pasted photo link by fetching it, then returns its place in the list. */
export async function addPhoto(submissionId: string, link: string): Promise<{ index: number } | { error: ErrorKey }> {
  const url = parsePublicUrl(findLink(String(link)));
  if (!url || !z.uuid().safeParse(submissionId).success) return { error: "photoLink" };
  url.protocol = "https:";
  const supabase = await createClient();
  const { data: own } = await supabase.from("url_submissions").select("id").eq("id", submissionId).maybeSingle();
  if (!own) return { error: "generic" };
  try {
    await resizePhoto(await fetchPhoto(url), 240);
  } catch (error) {
    if (!(error instanceof FetchFailure)) throw error;
    return { error: "photoLink" };
  }
  const { data: index, error } = await supabase.rpc("add_submission_photo", { p_id: submissionId, p_url: url.toString() });
  if (error) return { error: error.hint === "rate_limit" ? "photoLimit" : "generic" };
  return { index };
}

export async function addBrand(_: FormState, form: FormData): Promise<FormState> {
  const url = parsePublicUrl(findLink(text(form, "link")));
  if (!url) return { status: "error", fieldErrors: { link: "link" }, values: typed(form) };
  if (isSharedSite(url)) return { status: "error", fieldErrors: { link: "brandSite" }, values: typed(form) };
  const supabase = await createClient();
  const locale = await getLocale();
  const { data: match, error: lookup } = await supabase.rpc("find_brand", { p_domain: siteDomain(url) });
  if (lookup) return refused("Brand lookup failed", lookup, form);
  const [brand] = match;
  if (brand?.slug) return redirect({ href: { pathname: `/brand/${brand.slug}`, query: { from: "known" } }, locale });
  if (brand && brand.status !== "pending") return failed(form, "brandUnavailable");

  // The front page is where a brand says its name.
  const home = new URL("/", url);
  const { data: id, error } = await supabase.rpc("begin_submission", {
    p_url: home.toString(), p_canonical: canonicalUrl(home), p_channel: channel.parse(form.get("channel")), p_kind: "brand",
  });
  if (error) return refused("Link refused", error, form);
  // Somebody else already sent it, so there is nothing to ask.
  const reading: Reading = brand ? { status: "extracted", gap: null, found: null } : await read(home);
  if (reading.final && isSharedSite(new URL(reading.final))) return { status: "error", fieldErrors: { link: "brandSite" }, values: typed(form) };
  const { error: unfinished } = await supabase.rpc("finish_submission", {
    p_id: id, p_status: reading.found?.title ? "extracted" : reading.status, p_reason: reading.gap ?? "",
    p_extracted: reading.found satisfies Json, p_canonical: reading.canonical, p_final: reading.final,
  });
  if (unfinished) return refused("Reading not stored", unfinished, form);
  if (brand) return sendBrand(id, "-", form);
  return redirect({ href: `/add/${id}`, locale });
}

async function sendBrand(id: string, name: string, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { data: status, error } = await supabase.rpc("submit_brand", { p_id: id, p_name: name });
  if (error) return refused("Brand not sent", error, form);
  if (status !== "pending" && status !== "published") return failed(form, "brandUnavailable");
  return redirect({ href: { pathname: "/brands", query: { from: "sent" } }, locale: await getLocale() });
}

export async function submitBrand(_: FormState, form: FormData): Promise<FormState> {
  const parsed = brandNameSchema.safeParse({ id: text(form, "id"), name: text(form, "name") });
  if (!parsed.success) return invalid(parsed.error, form);
  return sendBrand(parsed.data.id, parsed.data.name, form);
}
