import "server-only";
import { waitUntil } from "@vercel/functions";
import { sql } from "kysely";
import { database } from "@/lib/database";
import { describeFailure, type Description, type Failure } from "./describe";

type Counted = Description & { times: number };

const keepDays = 30;
/** More kinds than this waiting at once would only be noise. */
const maxWaiting = 50;
const waiting = new Map<string, Counted>();
let saving = false;

async function save(failures: Counted[]): Promise<void> {
  // In one order everywhere, so that two servers saving the same rows never lock each other.
  const rows = failures
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ key, place, route, message, times }) => sql`(${key}, ${place}, ${route}, ${message}, ${times}::integer)`);
  await sql`
    insert into operations.failures as kept (key, place, route, message, times) values ${sql.join(rows)}
    on conflict (key, hour) do update set times = kept.times + excluded.times, last_at = excluded.last_at`.execute(database);
  await sql`delete from operations.failures where hour < now() - ${keepDays} * interval '1 day'`.execute(database);
}

/** One save at a time, so a flood of failures never takes more than one database connection. */
async function saveWaiting(): Promise<void> {
  saving = true;
  try {
    while (waiting.size > 0) {
      const batch = [...waiting.values()];
      waiting.clear();
      await save(batch);
    }
  } catch (error) {
    // Most likely the database itself is away. The outside check notices that.
    console.error("Failures not recorded", { code: (error as { code?: string }).code });
  } finally {
    saving = false;
  }
}

/** Counts something that broke. Never throws, and nobody waits for it. */
export function recordFailure(failure: Failure): void {
  const description = describeFailure(failure);
  const known = waiting.get(description.key);
  if (known) known.times += 1;
  else if (waiting.size < maxWaiting) waiting.set(description.key, { ...description, times: 1 });
  if (!saving) waitUntil(saveWaiting());
}
