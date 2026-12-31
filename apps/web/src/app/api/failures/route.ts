import { z } from "zod";
import { recordFailure } from "@/lib/failures/record";
import { hour, limit, network, take } from "@/lib/limits";

const maxBytes = 2_000;
const report = z.object({
  message: z.string().min(1).max(500),
  route: z.string().max(200).regex(/^\/[\w/[\].-]*$/),
});

/** A page that broke in somebody's browser. See features/visits/report-failure.ts. */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
  // Few enough that one network cannot raise the alarm alone.
  if (!(await take([limit(3, hour, "browser failures", await network())]))) return new Response(null, { status: 429 });
  const body = await request.text();
  if (body.length > maxBytes) return new Response(null, { status: 413 });
  const parsed = report.safeParse(parse(body));
  if (!parsed.success) return new Response(null, { status: 400 });
  recordFailure({ place: "browser", route: parsed.data.route, error: parsed.data.message });
  return new Response(null, { status: 204 });
}

function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}
