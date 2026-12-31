"use server";

import { collectionNameSchema } from "@lamma/core/validation";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { attempt, callFunction, runAs, type Db } from "@/lib/database";
import { failed, formAction, invalid, text, wrong } from "@/lib/form";
import { getUserId } from "@/lib/session";

const ids = z.array(z.uuid()).max(200);

/**
 * Does something of the shopper's own, after checking the ids it was sent.
 * Null when it did not happen: buttons show nothing they can't back up.
 */
async function own<T>(what: string, sent: string[], work: (db: Db, userId: string) => Promise<T>): Promise<T | null> {
  const userId = await getUserId();
  if (!userId || !ids.safeParse(sent).success) return null;
  const { data, error } = await attempt(runAs(userId, (db) => work(db, userId)));
  if (!error) return data;
  console.error(what, { code: error.code });
  return null;
}

/** Returns whether the change was stored. */
export async function setFollowing(brandId: string, follow: boolean): Promise<boolean> {
  const done = await own("Follow change failed", [brandId], async (db, userId) => {
    if (follow) {
      await db.insertInto("user_followed_brands").values({ user_id: userId, brand_id: brandId }).onConflict((conflict) => conflict.doNothing()).execute();
    } else {
      await db.deleteFrom("user_followed_brands").where("user_id", "=", userId).where("brand_id", "=", brandId).execute();
    }
    return true;
  });
  return done ?? false;
}

export async function saveProduct(productId: string, collectionIds: string[] = []): Promise<boolean> {
  const done = await own("Save failed", [productId, ...collectionIds], async (db, userId) => {
    const row = { user_id: userId, product_id: productId };
    await db.insertInto("saved_products").values(row).onConflict((conflict) => conflict.doNothing()).execute();
    if (collectionIds.length > 0) {
      await db
        .insertInto("collection_products")
        .values(collectionIds.map((id) => ({ ...row, collection_id: id })))
        .onConflict((conflict) => conflict.doNothing())
        .execute();
    }
    return true;
  });
  return done ?? false;
}

/** Returns the collections the product was in, so that Undo can put it back. */
export async function unsaveProduct(productId: string): Promise<string[] | null> {
  return own("Unsave failed", [productId], async (db, userId) => {
    const filed = await db
      .selectFrom("collection_products")
      .select("collection_id")
      .where("user_id", "=", userId)
      .where("product_id", "=", productId)
      .execute();
    await db.deleteFrom("saved_products").where("user_id", "=", userId).where("product_id", "=", productId).execute();
    return filed.map((item) => item.collection_id);
  });
}

export type CollectionChoice = { id: string; name: string; included: boolean };

export async function getCollectionChoices(productId: string): Promise<CollectionChoice[] | null> {
  return own("Collections not read", [productId], async (db, userId) => {
    const rows = await db
      .selectFrom("collections as collection")
      .leftJoin("collection_products as filed", (join) =>
        join.onRef("filed.collection_id", "=", "collection.id").on("filed.product_id", "=", productId))
      .select(["collection.id", "collection.name", "filed.product_id"])
      .where("collection.user_id", "=", userId)
      .orderBy("collection.updated_at", "desc")
      .execute();
    return rows.map(({ id, name, product_id: filed }) => ({ id, name, included: filed !== null }));
  });
}

export type SavedChoices = { items: { id: string; title: string; photo: string | null; included: boolean }[]; hasMore: boolean };
const choicesShown = 60;

/** The latest saved products, and which of them this collection holds. */
export async function getSavedChoices(collectionId: string): Promise<SavedChoices | null> {
  return own("Saved products not read", [collectionId], async (db, userId) => {
    const saved = await callFunction(db, "my_saved", { p_limit: choicesShown + 1 });
    const filed = await db.selectFrom("collection_products").select("product_id").where("collection_id", "=", collectionId).where("user_id", "=", userId).execute();
    const inside = new Set(filed.map((row) => row.product_id));
    return {
      items: saved.slice(0, choicesShown).map(({ id, title, photo }) => ({ id: id!, title: title ?? "", photo, included: inside.has(id!) })),
      hasMore: saved.length > choicesShown,
    };
  });
}

/** Adding also saves the product: a collection holds saved products only. */
export async function setInCollection(collectionId: string, productId: string, include: boolean): Promise<boolean> {
  if (include) return saveProduct(productId, [collectionId]);
  const done = await own("Unfiling failed", [collectionId, productId], async (db, userId) => {
    await db
      .deleteFrom("collection_products")
      .where("collection_id", "=", collectionId)
      .where("product_id", "=", productId)
      .where("user_id", "=", userId)
      .execute();
    return true;
  });
  return done ?? false;
}

/** Creates or, given an id, renames. */
export const saveCollection: (state: FormState, form: FormData) => Promise<FormState & { id?: string }> = formAction(async (form) => {
  const parsed = z.object({ name: collectionNameSchema }).safeParse({ name: text(form, "name") });
  if (!parsed.success) return invalid(parsed.error, form);
  const userId = await getUserId();
  const id = form.get("id");
  if (!userId || (id !== null && !z.uuid().safeParse(id).success)) return failed(form, "generic");
  const { name } = parsed.data;
  const { data, error } = await attempt(
    runAs(userId, (db) =>
      id
        ? db.updateTable("collections").set({ name }).where("id", "=", String(id)).returning("id").executeTakeFirst()
        : db.insertInto("collections").values({ user_id: userId, name }).returning("id").executeTakeFirst(),
    ),
  );
  if (error?.code === "23505") return wrong(form, "name", "collectionExists");
  if (error) throw error;
  // Renaming one that is gone, or was never theirs.
  if (!data) return failed(form, "generic");
  return { status: "success", id: data.id };
});

export async function deleteCollection(id: string): Promise<boolean> {
  const done = await own("Collection delete failed", [id], async (db) => {
    await db.deleteFrom("collections").where("id", "=", id).execute();
    return true;
  });
  return done ?? false;
}
