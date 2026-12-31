import { connection } from "next/server";
import { checkHealth } from "@/lib/failures/health";

/** Asked every hour from outside. See .github/workflows/watch.yml. */
export async function GET() {
  await connection();
  const health = await checkHealth();
  const well = health.database === "ok" && health.failures === "ok";
  // A good answer is shared for a minute, so that asking often costs the database nothing.
  return Response.json(health, {
    status: well ? 200 : 503,
    headers: { "Cache-Control": well ? "public, s-maxage=60" : "no-store" },
  });
}
