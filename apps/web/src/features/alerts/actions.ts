"use server";

import { z } from "zod";
import { attempt, runAs } from "@/lib/database";
import { getUserId } from "@/lib/session";

/** Marks the alerts that were on screen, and not one that arrived meanwhile. */
export async function markSeen(ids: string[]): Promise<void> {
  const userId = await getUserId();
  if (!userId || !z.array(z.uuid()).min(1).max(200).safeParse(ids).success) return;
  const { error } = await attempt(
    runAs(userId, (db) =>
      db.updateTable("notifications").set({ read_at: new Date() }).where("user_id", "=", userId).where("id", "in", ids).where("read_at", "is", null).execute()),
  );
  if (error) console.error("Alerts not marked", { code: error.code });
}
