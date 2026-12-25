import type { Database } from "@lamma/core/database";
import { createServerClient } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import { cookieOptions } from "@/lib/supabase/cookies";

const handleI18n = createIntlMiddleware(routing);

const signedInOnly = /^\/(?:home|discover|product|brand|brands|saved|collections|add|admin|settings|onboarding|reset-password)(?:\/|$)/;
const signedOutOnly = /^\/(?:sign-in|sign-up|forgot-password)?$/;

/**
 * Refreshes the session, then resolves the language. Redirects here are a
 * convenience: pages check the session again and RLS protects the data.
 */
export async function proxy(request: NextRequest) {
  const pendingCookies: { name: string; value: string; options: object }[] = [];
  const pendingHeaders: Record<string, string> = {};

  const supabase = createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        // Update the request too, so this render already sees the new session.
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        pendingCookies.push(...cookiesToSet);
        Object.assign(pendingHeaders, headers);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  let response = handleI18n(request);

  const [, locale, rest] = /^\/(ar|en)(\/.*)?$/.exec(request.nextUrl.pathname) ?? [];
  if (locale) {
    const path = rest ?? "/";
    if (!signedIn && signedInOnly.test(path)) {
      const url = new URL(`/${locale}/sign-in`, request.url);
      url.searchParams.set("next", path + request.nextUrl.search);
      response = NextResponse.redirect(url);
    } else if (signedIn && signedOutOnly.test(path) && !request.nextUrl.searchParams.has("expired")) {
      response = NextResponse.redirect(new URL(`/${locale}/home`, request.url));
    }
  }

  for (const { name, value, options } of pendingCookies) response.cookies.set(name, value, options);
  for (const [key, value] of Object.entries(pendingHeaders)) response.headers.set(key, value);
  return response;
}

export const config = {
  // Everything except route handlers, Next.js internals and files.
  matcher: ["/((?!auth/|api/|photo/|_next/|_vercel/|opengraph-image|icon|apple-icon|.*\\..*).*)"],
};
