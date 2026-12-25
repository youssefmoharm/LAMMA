/** Query parameters that only say where a click came from. */
const tracking = /^(?:utm_.+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|ttclid|twclid|igshid|igsh|mc_[ce]id|_ga|srsltid|ref_src)$/i;

/**
 * Reads a public web address, or returns null. Rejects anything that is not a
 * plain http(s) link to a named public host: no credentials, ports, IP
 * addresses or local names. Phase 3 must still check the resolved address
 * before fetching.
 */
export function parsePublicUrl(value: string): URL | null {
  if (value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname;
  // The last label of a public name is never all digits, which excludes IPv4.
  if (!/^(?:[a-z0-9-]+\.)+(?!\d+$)[a-z0-9-]{2,}$/.test(host)) return null;
  if (/\.(?:local|localhost|internal|home|lan|arpa)$/.test(host)) return null;
  return url;
}

/** One spelling per page, so that the same product is recognised twice. */
export function canonicalUrl(url: URL): string {
  const result = new URL(url);
  result.protocol = "https:";
  result.hash = "";
  for (const name of [...result.searchParams.keys()]) {
    if (tracking.test(name)) result.searchParams.delete(name);
  }
  result.searchParams.sort();
  if (result.pathname !== "/") result.pathname = result.pathname.replace(/\/+$/, "");
  return result.toString();
}

export const siteDomain = (url: URL): string => url.hostname.replace(/^www\./, "");

/** A readable address segment. Empty when the name has no Latin letters. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}
