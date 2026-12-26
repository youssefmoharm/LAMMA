import "server-only";
import { siteDomain } from "@lamma/core/urls";
import type { Json } from "@lamma/database/types";
import { z } from "zod";
import type { Extracted } from "@/lib/links/extract";
import type { FailureReason } from "@/lib/links/safe-fetch";
import { isFrontPage, isSharedSite } from "@/lib/links/sites";
import { asViewer, call } from "@/lib/session";

/** Why the review page has gaps. Null means everything was read. */
export type Gap = FailureReason | "incomplete" | "not_product" | "no_details";
const gaps = ["social", "robots", "blocked", "not_found", "unreachable", "wrong_type", "too_large", "incomplete", "not_product", "no_details"] as const satisfies readonly Gap[];

type Details = { title?: string; image_url?: string; price?: number; currency_code?: string; brand_name?: string; category_id?: string };
export type Submission = {
  id: string;
  kind: "product" | "brand";
  /** False if reading was interrupted, so there is nothing to review. */
  isRead: boolean;
  link: string;
  store: string;
  gap: Gap | null;
  found: Partial<Extracted>;
  /** What the shopper confirmed before, when they come back to correct it. */
  details: Details | null;
  productId: string | null;
};

const object = (value: Json | null): Record<string, Json | undefined> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};

export async function getSubmission(id: string): Promise<Submission | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const row = await asViewer((db) =>
    db
      .selectFrom("url_submissions")
      .select(["id", "kind", "status", "failure_reason", "submitted_url", "final_url", "extracted", "details", "product_id"])
      .where("id", "=", id)
      .executeTakeFirst(),
  );
  if (!row) return null;
  const link = row.final_url ?? row.submitted_url;
  return {
    id: row.id,
    kind: row.kind === "brand" ? "brand" : "product",
    isRead: row.status !== "received",
    link,
    store: siteDomain(new URL(link)),
    gap: row.status === "extracted" ? null : gaps.find((gap) => gap === row.failure_reason) ?? "incomplete",
    found: object(row.extracted) as Partial<Extracted>,
    details: row.details === null ? null : (object(row.details) as Details),
    productId: row.product_id,
  };
}

/** Names in the public lists, offered while typing so that one brand is not spelled five ways. */
export async function getBrandNames(): Promise<string[]> {
  const rows = await asViewer((db) =>
    db.selectFrom("brands").select("name").where("status", "=", "published").where("listing", "=", "public").orderBy("name").limit(500).execute(),
  );
  return rows.map((brand) => brand.name);
}

/** The published brand whose own site this is. */
export async function getBrandOfStore(store: string): Promise<string | null> {
  const [brand] = await call("find_brand", { p_domain: store });
  return brand?.name ?? null;
}

/** Whether a shared page could still bring its whole brand along, which only the shopper can decide. */
export async function offersBrand(link: string): Promise<boolean> {
  const url = new URL(link);
  if (isSharedSite(url) || isFrontPage(url)) return false;
  const [brand] = await call("find_brand", { p_domain: siteDomain(url) });
  if (!brand) return true;
  const followed = await asViewer((db) =>
    db.selectFrom("user_followed_brands").select("brand_id").where("brand_id", "=", brand.id).executeTakeFirst(),
  );
  return brand.status === "published" && !followed;
}

/** The shop behind a link, if it could be a brand that nobody has sent to LAMMA yet. */
export async function getUnlistedStore(link: string): Promise<string | null> {
  const url = new URL(link);
  if (isSharedSite(url)) return null;
  const store = siteDomain(url);
  const [brand] = await call("find_brand", { p_domain: store });
  return brand ? null : store;
}
