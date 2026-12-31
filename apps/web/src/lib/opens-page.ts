import "server-only";
import { headers } from "next/headers";

/**
 * Whether the browser asked for a whole page. Otherwise the app asked for a
 * part of one, often ahead of time for a link that is only on screen.
 */
export const opensPage = async (): Promise<boolean> => (await headers()).get("sec-fetch-dest") !== "empty";
