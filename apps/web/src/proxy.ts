import { betterAuth } from "better-auth";
import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { authOptions } from "@/lib/auth/options";
import { privateSections } from "@/lib/sections";

const handleI18n = createIntlMiddleware(routing);
// Without the plugin that writes cookies through Next.js: there is a response to put them on here.
const auth = betterAuth(authOptions);

const signedInOnly = new RegExp(`^/(?:${privateSections.join("|")})(?:/|$)`);
const signedOutOnly = /^\/(?:sign-in|sign-up)?$/;

/**
 * Refreshes the session, then resolves the language. Redirects here are a
 * convenience: pages check the session again and row-level security protects the
 * data.
 */
export async function proxy(request: NextRequest) {
  let signedIn: boolean | null = null;
  let cookies: string[] = [];
  try {
    const { response: session, headers } = await auth.api.getSession({ headers: request.headers, returnHeaders: true });
    signedIn = session !== null;
    cookies = headers.getSetCookie();
  } catch {
    // Already logged. While the database is away nobody is sent anywhere, and pages that don't need it still open.
  }
  // Update the request too, so this render already sees the new session.
  for (const cookie of cookies) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
    if (name) request.cookies.set(name, decodeURIComponent(value ?? ""));
  }

  let response = handleI18n(request);

  const [, locale, rest] = /^\/(ar|en)(\/.*)?$/.exec(request.nextUrl.pathname) ?? [];
  if (locale) {
    const path = rest ?? "/";
    if (signedIn === false && signedInOnly.test(path)) {
      const url = new URL(`/${locale}/sign-in`, request.url);
      url.searchParams.set("next", path + request.nextUrl.search);
      response = NextResponse.redirect(url);
    } else if (signedIn && signedOutOnly.test(path) && !request.nextUrl.searchParams.has("expired")) {
      response = NextResponse.redirect(new URL(`/${locale}/home`, request.url));
    }
  }

  for (const cookie of cookies) response.headers.append("Set-Cookie", cookie);
  if (cookies.length > 0) response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  // Everything except route handlers, Next.js internals and files.
  matcher: ["/((?!api/|photo/|_next/|_vercel/|opengraph-image|icon|apple-icon|.*\\..*).*)"],
};
