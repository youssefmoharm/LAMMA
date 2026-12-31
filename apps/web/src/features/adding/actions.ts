"use server";

import { canonicalUrl, findLink, parsePublicUrl, siteDomain } from "@lamma/core/urls";
import { brandNameSchema, submissionSchema } from "@lamma/core/validation";
import type { Functions, SubmissionStatus } from "@lamma/database/types";
import { getLocale } from "next-intl/server";
import { RedirectType } from "next/navigation";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { setFollowing } from "@/features/library/actions";
import type { ErrorKey, FormState } from "@/lib/action-state";
import { mayReadLink } from "@/lib/auth/limits";
import { attempt } from "@/lib/database";
import { failed, formAction, invalid, text, wrong } from "@/lib/form";
import type { Extracted } from "@/lib/links/extract";
import { fetchPhoto, resizePhoto } from "@/lib/links/photo";
import { readPage } from "@/lib/links/read-page";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { isFrontPage, isSharedSite, isShortLink, isSocial } from "@/lib/links/sites";
import { asViewer, call, getUserId } from "@/lib/session";
import { getBrandOfStore, getSubmission, type Gap } from "./data";

/** Something this shopper can already open: published, or saved by them before. */
async function findKnown(canonical: string): Promise<string | null> {
  const product = await asViewer((db) =>
    db
      .selectFrom("products as product")
      .leftJoin("saved_products as saved", "saved.product_id", "product.id")
      .select("product.id")
      .where("product.canonical_url", "=", canonical)
      .where((eb) => eb.or([eb("product.status", "=", "published"), eb("saved.custom_title", "is not", null)]))
      .executeTakeFirst(),
  );
  return product?.id ?? null;
}

type Reading = { status: SubmissionStatus; gap: Gap | null; found: Extracted | null; canonical?: string; final?: string };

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

/** Counts this against the shopper's limit and returns the new submission's id, or null once it is reached. */
async function begin(args: Functions["begin_submission"]["args"]): Promise<string | null> {
  const { data, error } = await attempt(call("begin_submission", args));
  if (error && error.hint !== "rate_limit") throw error;
  return data ?? null;
}

/** The same promise for a link that is read without a submission of its own. */
async function mayRead(): Promise<boolean> {
  const userId = await getUserId();
  return userId !== null && (await mayReadLink(userId));
}

/** Coming from another app, "back" should leave LAMMA and not add the same thing again. */
const step = (form: FormData) => (channel.parse(form.get("channel")) === "web_share" ? RedirectType.replace : RedirectType.push);

/** What a product's own page states, which can be saved without asking first. Null when the shopper has to look. */
async function readyToSave(url: URL, { gap, found, final }: Reading) {
  if (!found?.title || (gap !== null && gap !== "incomplete")) return null;
  return {
    title: found.title,
    brand: found.brand ?? (await getBrandOfStore(siteDomain(final ? new URL(final) : url))),
    price: found.price,
    currency_code: found.currency,
    photo: found.images.length > 0 ? 0 : null,
  };
}

/** Takes any link, from any page of a shop: the shopper says whether they want the whole brand. A front page is always one. */
export const addLink = formAction(async (form) => {
  const url = parsePublicUrl(findLink(text(form, "link")));
  if (!url) return wrong(form, "link", "link");
  const wantsBrand = form.get("as") === "brand";
  if (wantsBrand && isSharedSite(url)) return wrong(form, "link", "brandSite");
  if (wantsBrand || (isFrontPage(url) && !isSharedSite(url))) return sendSite(url, form);
  const locale = await getLocale();
  const canonical = canonicalUrl(url);
  let known = await findKnown(canonical);
  if (!known) {
    const id = await begin({ p_url: url.toString(), p_canonical: canonical, p_channel: channel.parse(form.get("channel")), p_kind: "product" });
    if (!id) return failed(form, "linkLimit");
    const reading = await read(url);
    await call("finish_submission", {
      p_id: id, p_status: reading.status, p_reason: reading.gap ?? "", p_extracted: reading.found,
      p_canonical: reading.canonical, p_final: reading.final,
    });
    // The page may have named an address LAMMA already knows.
    known = reading.canonical ? await findKnown(reading.canonical) : null;
    if (!known) {
      const details = await readyToSave(url, reading);
      if (!details) return redirect({ href: `/add/${id}`, locale }, step(form));
      const saved = await call("save_submission", { p_id: id, p: details });
      return redirect({ href: { pathname: `/product/${saved}`, query: { from: "added" } }, locale }, step(form));
    }
  }
  return redirect({ href: { pathname: `/product/${known}`, query: { from: "known" } }, locale }, step(form));
});

export const saveSubmission = formAction(async (form) => {
  const names = ["id", "title", "brand", "price", "currency", "categoryId", "collectionId", "photo"] as const;
  const parsed = submissionSchema.safeParse(Object.fromEntries(names.map((name) => [name, text(form, name)])));
  if (!parsed.success) return invalid(parsed.error, form);
  const { id, currency, categoryId, collectionId, ...details } = parsed.data;
  const productId = await call("save_submission", {
    p_id: id,
    p: { ...details, currency_code: currency, category_id: categoryId, collection_id: collectionId },
  });
  return redirect({ href: { pathname: `/product/${productId}`, query: { from: "added" } }, locale: await getLocale() });
});

/** As in `add_submission_photo`. */
const maxPhotos = 24;

/** Checks a pasted photo link by fetching it, then returns its place in the list. */
export async function addPhoto(submissionId: string, link: string): Promise<{ index: number } | { error: ErrorKey }> {
  const url = parsePublicUrl(findLink(String(link)));
  if (!url || !z.uuid().safeParse(submissionId).success) return { error: "photoLink" };
  url.protocol = "https:";
  const { data: own, error: lookup } = await attempt(
    asViewer((db) => db.selectFrom("url_submissions").select("extracted").where("id", "=", submissionId).executeTakeFirst()),
  );
  if (lookup || !own) return { error: "generic" };
  // The database has the last word on both. Asking first saves the shop a pointless visit.
  const { images = [] } = (own.extracted ?? {}) as Partial<Extracted>;
  if (images.length >= maxPhotos) return { error: "photoLimit" };
  if (!(await mayRead())) return { error: "rateLimit" };
  try {
    await resizePhoto(await fetchPhoto(url), 240);
  } catch (error) {
    if (!(error instanceof FetchFailure)) throw error;
    return { error: "photoLink" };
  }
  const { data: index, error } = await attempt(call("add_submission_photo", { p_id: submissionId, p_url: url.toString() }));
  if (error) return { error: error.hint === "rate_limit" ? "photoLimit" : "generic" };
  return { index };
}

export const addBrand = formAction(async (form) => {
  const url = parsePublicUrl(findLink(text(form, "link")));
  if (!url) return wrong(form, "link", "link");
  if (isSharedSite(url)) return wrong(form, "link", "brandSite");
  return sendSite(url, form);
});

/** Follows the brand whose site this is, adding it first if LAMMA doesn't have it yet. */
async function sendSite(link: URL, form: FormData): Promise<FormState> {
  const locale = await getLocale();
  if (isShortLink(link) && !(await mayRead())) return failed(form, "linkLimit");
  const target = isShortLink(link) ? (await read(link)).final : link.toString();
  if (!target) return wrong(form, "link", "brandSite");
  const url = new URL(target);
  if (isSharedSite(url)) return wrong(form, "link", "brandSite");
  const [brand] = await call("find_brand", { p_domain: siteDomain(url) });
  if (brand?.slug) {
    if (!(await setFollowing(brand.id, true))) return failed(form, "generic");
    return openBrand(brand.slug, form);
  }
  if (brand && brand.status !== "published") return failed(form, "brandUnavailable");

  // The front page is where a brand says its name.
  const home = new URL("/", url);
  const id = await begin({
    p_url: home.toString(), p_canonical: canonicalUrl(home), p_channel: channel.parse(form.get("channel")), p_kind: "brand",
  });
  if (!id) return failed(form, "linkLimit");
  const reading = await read(home);
  if (reading.final && isSharedSite(new URL(reading.final))) return wrong(form, "link", "brandSite");
  await call("finish_submission", {
    p_id: id, p_status: reading.found?.title ? "extracted" : reading.status, p_reason: reading.gap ?? "",
    p_extracted: reading.found, p_canonical: reading.canonical, p_final: reading.final,
  });
  // Nothing to ask when the site states its own name, or when somebody else already added it.
  const name = reading.found?.siteName ?? (brand && "-");
  if (name) return sendBrand(id, name, form);
  return redirect({ href: `/add/${id}`, locale }, step(form));
}

async function sendBrand(id: string, name: string, form: FormData): Promise<FormState> {
  await call("submit_brand", { p_id: id, p_name: name });
  const submission = await getSubmission(id);
  const [brand] = submission ? await call("find_brand", { p_domain: submission.store }) : [];
  if (!brand?.slug) return failed(form, "brandUnavailable");
  return openBrand(brand.slug, form);
}

async function openBrand(slug: string, form: FormData): Promise<never> {
  return redirect({ href: { pathname: `/brand/${slug}`, query: { from: "added" } }, locale: await getLocale() }, step(form));
}

export const submitBrand = formAction(async (form) => {
  const parsed = brandNameSchema.safeParse({ id: text(form, "id"), name: text(form, "name") });
  if (!parsed.success) return invalid(parsed.error, form);
  return sendBrand(parsed.data.id, parsed.data.name, form);
});
