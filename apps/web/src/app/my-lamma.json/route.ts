import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { call, getUserId } from "@/lib/session";

/** Everything LAMMA holds about whoever is asking, as a file for them to keep. */
export async function GET(request: NextRequest) {
  if (!(await getUserId())) return NextResponse.redirect(new URL("/sign-in?expired=1", request.url));
  const data = await call("export_my_data", {});
  // The browser's copy of a session can outlive a deleted account by a few minutes.
  if (!data) return NextResponse.redirect(new URL("/sign-in?expired=1", request.url));
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="my-lamma.json"',
      "Cache-Control": "private, no-store",
    },
  });
}
