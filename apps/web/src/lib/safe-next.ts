/**
 * Returns a same-site path to continue to, or the fallback.
 * Guards every `next` parameter against open redirects.
 */
export function safeNext(value: unknown, fallback = "/home"): string {
  if (typeof value !== "string" || value.length > 4096) return fallback;
  // Reject protocol-relative paths, backslash tricks and control characters.
  if (!/^\/(?![/\\])[^\\\u0000-\u001f\u007f]*$/.test(value)) return fallback;
  const base = "https://lamma.invalid";
  const url = new URL(value, base);
  // Normalising "/.//host" can still produce "//host".
  if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search;
}
