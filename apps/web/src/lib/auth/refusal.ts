import "server-only";
import { isAPIError } from "better-auth/api";

/** Returns the library's reason for saying no, or null. Anything that broke is thrown on. */
export async function refusal(work: Promise<unknown>): Promise<string | null> {
  try {
    await work;
    return null;
  } catch (error) {
    if (!isAPIError(error) || error.statusCode >= 500) throw error;
    return error.body?.code ?? "UNKNOWN";
  }
}
