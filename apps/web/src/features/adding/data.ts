import "server-only";
import type { Json } from "@lamma/core/database";
import { siteDomain } from "@lamma/core/urls";
import { z } from "zod";
import type { Extracted } from "@/lib/links/extract";
import type { FailureReason } from "@/lib/links/safe-fetch";
import { createClient } from "@/lib/supabase/server";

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
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("url_submissions")
    .select("id, kind, status, failure_reason, submitted_url, final_url, extracted, details, product_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the link", { cause: error });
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

/** Published names, offered while typing so that one brand is not spelled five ways. */
export async function getBrandNames(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("brands").select("name").eq("status", "published").order("name").limit(500);
  if (error) throw new Error("Could not load brands", { cause: error });
  return data.map((brand) => brand.name);
}

/** The published brand whose own site this is. */
export async function getBrandOfStore(store: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_brand", { p_domain: store });
  if (error) throw new Error("Could not look up the store", { cause: error });
  return data[0]?.name ?? null;
}
