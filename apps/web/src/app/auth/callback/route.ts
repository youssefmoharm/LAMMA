import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/** Google returns here with a one-time code. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"), "/ar/home");
  const locale = next.startsWith("/en/") ? "en" : "ar";
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, env.siteUrl));
    console.error("OAuth exchange failed", { code: error.code });
  }
  return NextResponse.redirect(new URL(`/${locale}/sign-in?error=oauth`, env.siteUrl));
}
