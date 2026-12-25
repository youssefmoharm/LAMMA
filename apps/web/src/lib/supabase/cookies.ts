import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * LAMMA talks to Supabase only from the server, so page scripts never need the
 * session cookie. Keep it httpOnly unless a browser client is introduced.
 */
export const cookieOptions: CookieOptionsWithName = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ?? false,
  path: "/",
};
