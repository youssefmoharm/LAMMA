"use server";

import { z } from "zod";
import { attempt, runAs, type Db } from "@/lib/database";
import { getUserId } from "@/lib/session";

/** Changes one of the shopper's own links. Returns whether that was stored. */
async function change(collectionId: string, work: (db: Db, userId: string) => Promise<unknown>): Promise<boolean> {
  const userId = await getUserId();
  if (!userId || !z.uuid().safeParse(collectionId).success) return false;
  const { error } = await attempt(runAs(userId, (db) => work(db, userId)));
  if (error) console.error("Sharing change failed", { code: error.code });
  return !error;
}

/** Makes the link, or changes what the one there is shows. The database makes the key. */
export async function shareCollection(collectionId: string, includesOwn: boolean): Promise<boolean> {
  const choice = { includes_own: includesOwn === true };
  return change(collectionId, (db, userId) =>
    db
      .insertInto("collection_shares")
      .values({ collection_id: collectionId, user_id: userId, ...choice })
      .onConflict((conflict) => conflict.column("collection_id").doUpdateSet(choice))
      .execute());
}

/** The link stops for good. Sharing again makes another one. */
export async function stopSharing(collectionId: string): Promise<boolean> {
  return change(collectionId, (db) => db.deleteFrom("collection_shares").where("collection_id", "=", collectionId).execute());
}
