import "server-only";
import { limit, minute, network, take } from "@/lib/limits";

/**
 * Before typed words are taken to the stores. Each new search is a question to
 * several of them, unlike a category, whose answer everybody shares. The last
 * limit is for all of LAMMA together, so that no store is ever rushed.
 */
export async function maySearchStores(userId: string | null): Promise<boolean> {
  const everyone = [limit(400, 10 * minute, "store searches", await network()), limit(1200, 10 * minute, "store searches", "all")];
  return take(userId ? [limit(60, 10 * minute, "store searches", "person", userId), ...everyone] : everyone);
}
