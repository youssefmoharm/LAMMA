import "server-only";
import { sql } from "kysely";
import { database } from "@/lib/database";

/** In two to three hours. One visitor can report only a few from the browser, so ten there means several people. */
const tooMany = { server: 3, browser: 10 };

export type Health = { database: "ok" | "down"; failures: "ok" | "many" | "unknown" };

/** Whether the site works. It gives no details, because anybody can ask. */
export async function checkHealth(): Promise<Health> {
  try {
    const { rows } = await sql<{ server: number; browser: number }>`
      select coalesce(sum(times) filter (where place <> 'browser'), 0) as server,
        coalesce(sum(times) filter (where place = 'browser'), 0) as browser
      from operations.failures
      where hour >= date_trunc('hour', now(), 'UTC') - interval '2 hours'`.execute(database);
    const { server, browser } = rows[0]!;
    return { database: "ok", failures: server >= tooMany.server || browser >= tooMany.browser ? "many" : "ok" };
  } catch (error) {
    console.error("Health check failed", { code: (error as { code?: string }).code });
    return { database: "down", failures: "unknown" };
  }
}
