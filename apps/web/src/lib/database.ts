import "server-only";
import type { Functions, Tables } from "@lamma/database/types";
import { attachDatabasePool } from "@vercel/functions";
import { Kysely, PostgresDialect, sql, type Transaction } from "kysely";
import pg from "pg";
import { env } from "./env";

/** Sizes and prices arrive as numbers. The database keeps both far below where a number loses precision. */
const asNumbers = [pg.types.builtins.INT8, pg.types.builtins.NUMERIC];

function connect(): Kysely<Tables> {
  const pool = new pg.Pool({
    connectionString: env.databaseUrl,
    max: 5,
    // Long enough for a sleeping database to wake up.
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 5_000,
    types: {
      getTypeParser: (type: number, format?: "text" | "binary") =>
        asNumbers.includes(type) ? Number : pg.types.getTypeParser(type, format as "text"),
    } as pg.CustomTypesConfig,
  });
  // The next query opens a new connection. Without a listener, losing an idle one would end the process.
  pool.on("error", (error) => console.error("Idle database connection lost", { code: (error as pg.DatabaseError).code }));
  attachDatabasePool(pool);
  return new Kysely<Tables>({ dialect: new PostgresDialect({ pool }) });
}

// While developing, every edit loads this file again. Keep the connections.
const kept = globalThis as { lammaDatabase?: Kysely<Tables> };

/**
 * The app's login, which reaches the sign-in tables and nothing else. Anything
 * of LAMMA's goes through `asViewer` in session.ts.
 */
export const database = kept.lammaDatabase ?? connect();
if (process.env.NODE_ENV !== "production") kept.lammaDatabase = database;

export type Db = Transaction<Tables>;

/**
 * A query that failed. It carries what the code needs to react, and leaves out
 * the parts of PostgreSQL's answer that quote the row, which end up in logs.
 */
export class DatabaseFailure extends Error {
  readonly code: string;
  readonly hint?: string;
  readonly constraint?: string;

  constructor(error: Error) {
    super(error.message);
    this.name = "DatabaseFailure";
    const { code, hint, constraint } = error as Partial<pg.DatabaseError>;
    this.code = code ?? "";
    this.hint = hint;
    this.constraint = constraint;
  }
}

type Role = "lamma_shopper" | "lamma_visitor" | "lamma_keeper";

async function inRole<T>(role: Role, viewerId: string, work: (db: Db) => Promise<T>): Promise<T> {
  try {
    return await database.transaction().execute(async (db) => {
      // Both settings end with the transaction, so the connection's next user starts with neither.
      await sql`select set_config('role', ${role}, true), set_config('lamma.viewer_id', ${viewerId}, true)`.execute(db);
      return work(db);
    });
  } catch (error) {
    throw error instanceof Error ? new DatabaseFailure(error) : error;
  }
}

/**
 * Runs `work` in one transaction as this shopper, or as a visitor. Row-level
 * security decides what that can reach.
 */
export const runAs = <T>(userId: string | null, work: (db: Db) => Promise<T>): Promise<T> =>
  inRole(userId ? "lamma_shopper" : "lamma_visitor", userId ?? "", work);

type KeeperFunction = Extract<keyof Functions, `keeper_${string}`>;

/** For the daily job, which works for nobody in particular. Its role can call these functions and nothing else. */
export const callAsKeeper = <Name extends KeeperFunction>(name: Name, args: Functions[Name]["args"]) =>
  inRole("lamma_keeper", "", (db) => callFunction(db, name, args));

/** Calls one of LAMMA's own database functions. An argument left out keeps its default. */
export async function callFunction<Name extends keyof Functions>(
  db: Db,
  name: Name,
  args: Functions[Name]["args"],
): Promise<Functions[Name]["returns"]> {
  const named = Object.entries(args).filter(([, value]) => value !== undefined);
  const { rows } = await sql<Record<string, unknown>>`
    select * from ${sql.id("public", name)}(${sql.join(named.map(([arg, value]) => sql`${sql.id(arg)} => ${value}`))}) as result`.execute(db);
  // A function that returns one value gives a single column, named after the alias.
  const [first] = rows;
  return (first && "result" in first ? first.result : rows) as Functions[Name]["returns"];
}

/** For a change the database may refuse for a reason that the shopper should hear. */
export async function attempt<T>(work: Promise<T>): Promise<{ data: T; error?: undefined } | { data?: undefined; error: DatabaseFailure }> {
  try {
    return { data: await work };
  } catch (error) {
    if (error instanceof DatabaseFailure) return { error };
    throw error;
  }
}
