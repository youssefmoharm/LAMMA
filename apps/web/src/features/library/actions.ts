"use server";

import { collectionNameSchema, fieldErrors } from "@lamma/core/validation";
import { z } from "zod";
import type { ErrorKey, FormState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";

const ids = z.array(z.uuid()).max(200);

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data ? { supabase, userId: data.claims.sub } : null;
}

function report(what: string, error: { code: string }): false {
  console.error(what, { code: error.code });
  return false;
}

/** Returns whether the change was stored. Buttons show nothing they can't back up. */
export async function setFollowing(brandId: string, follow: boolean): Promise<boolean> {
  const user = await session();
  if (!user || !z.uuid().safeParse(brandId).success) return false;
  const row = { user_id: user.userId, brand_id: brandId };
  const follows = user.supabase.from("user_followed_brands");
  const { error } = follow ? await follows.upsert(row, { ignoreDuplicates: true }) : await follows.delete().match(row);
  return error ? report("Follow change failed", error) : true;
}

export async function saveProduct(productId: string, collectionIds: string[] = []): Promise<boolean> {
  const user = await session();
  if (!user || !ids.safeParse([productId, ...collectionIds]).success) return false;
  const row = { user_id: user.userId, product_id: productId };
  const { error } = await user.supabase.from("saved_products").upsert(row, { ignoreDuplicates: true });
  if (error) return report("Save failed", error);
  if (collectionIds.length === 0) return true;
  const { error: filing } = await user.supabase
    .from("collection_products")
    .upsert(collectionIds.map((id) => ({ ...row, collection_id: id })), { ignoreDuplicates: true });
  return filing ? report("Filing failed", filing) : true;
}

/** Returns the collections the product was in, so that Undo can put it back. */
export async function unsaveProduct(productId: string): Promise<string[] | null> {
  const user = await session();
  if (!user || !z.uuid().safeParse(productId).success) return null;
  const row = { user_id: user.userId, product_id: productId };
  const filed = await user.supabase.from("collection_products").select("collection_id").match(row);
  if (filed.error) {
    report("Unsave failed", filed.error);
    return null;
  }
  const { error } = await user.supabase.from("saved_products").delete().match(row);
  if (error) {
    report("Unsave failed", error);
    return null;
  }
  return filed.data.map((item) => item.collection_id);
}

export type CollectionChoice = { id: string; name: string; included: boolean };

export async function getCollectionChoices(productId: string): Promise<CollectionChoice[] | null> {
  const user = await session();
  if (!user || !z.uuid().safeParse(productId).success) return null;
  const [all, filed] = await Promise.all([
    user.supabase.from("collections").select("id, name").order("updated_at", { ascending: false }),
    user.supabase.from("collection_products").select("collection_id").eq("product_id", productId),
  ]);
  if (all.error || filed.error) return null;
  const included = new Set(filed.data.map((item) => item.collection_id));
  return all.data.map((item) => ({ ...item, included: included.has(item.id) }));
}

/** Adding also saves the product: a collection holds saved products only. */
export async function setInCollection(collectionId: string, productId: string, include: boolean): Promise<boolean> {
  if (include) return saveProduct(productId, [collectionId]);
  const user = await session();
  if (!user || !ids.safeParse([collectionId, productId]).success) return false;
  const { error } = await user.supabase
    .from("collection_products")
    .delete()
    .match({ collection_id: collectionId, product_id: productId, user_id: user.userId });
  return error ? report("Unfiling failed", error) : true;
}

/** Creates or, given an id, renames. */
export async function saveCollection(_: FormState, form: FormData): Promise<FormState & { id?: string }> {
  const values = { name: String(form.get("name") ?? "") };
  const parsed = z.object({ name: collectionNameSchema }).safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) as Record<string, ErrorKey>, values };
  }
  const user = await session();
  const id = form.get("id");
  if (!user || (id !== null && !z.uuid().safeParse(id).success)) return { status: "error", formError: "generic", values };
  const collections = user.supabase.from("collections");
  const { data, error } = id
    ? await collections.update({ name: parsed.data.name }).eq("id", String(id)).select("id").maybeSingle()
    : await collections.insert({ user_id: user.userId, name: parsed.data.name }).select("id").maybeSingle();
  if (error?.code === "23505") return { status: "error", fieldErrors: { name: "collectionExists" }, values };
  if (error || !data) return { status: "error", formError: "generic", values };
  return { status: "success", id: data.id };
}

export async function deleteCollection(id: string): Promise<boolean> {
  const user = await session();
  if (!user || !z.uuid().safeParse(id).success) return false;
  const { error } = await user.supabase.from("collections").delete().eq("id", id);
  return error ? report("Collection delete failed", error) : true;
}
