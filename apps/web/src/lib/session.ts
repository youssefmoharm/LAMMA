import "server-only";
import type { Functions } from "@lamma/database/types";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "./auth";
import { callFunction, runAs, type Db } from "./database";

/** Who is signed in, or null. Checked once per page. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export const getUserId = async (): Promise<string | null> => (await getSession())?.user.id ?? null;

/** Reads or writes LAMMA's data as whoever is asking. Row-level security decides what they can reach. */
export async function asViewer<T>(work: (db: Db) => Promise<T>): Promise<T> {
  return runAs(await getUserId(), work);
}

/** Calls one of LAMMA's own database functions as whoever is asking. */
export const call = <Name extends keyof Functions>(name: Name, args: Functions[Name]["args"]) =>
  asViewer((db) => callFunction(db, name, args));
