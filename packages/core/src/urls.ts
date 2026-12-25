/** Query parameters that only say where a click came from. */
const tracking = /^(?:utm_.+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|ttclid|twclid|igshid|igsh|mc_[ce]id|_ga|srsltid|ref_src)$/i;

/**
 * Reads a public web address, or returns null. Rejects anything that is not a
 * plain http(s) link to a named public host: no credentials, ports, IP
 * addresses or local names. Anything that fetches it must still check the
 * resolved address.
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
  result.hostname = siteDomain(url);
  result.hash = "";
  for (const name of [...result.searchParams.keys()]) {
    if (tracking.test(name)) result.searchParams.delete(name);
  }
  result.searchParams.sort();
  if (result.pathname !== "/") result.pathname = result.pathname.replace(/\/+$/, "");
  return result.toString();
}

export const siteDomain = (url: URL): string => url.hostname.replace(/^www\./, "");

/** The link in something pasted or shared, which often comes wrapped in a message. */
export function findLink(text: string): string {
  const trimmed = text.trim();
  const inside = /https?:\/\/[^\s<>"]+/i.exec(trimmed)?.[0].replace(/[.,!?،؟)»]+$/, "");
  return inside ?? (/^[^\s/]+\.[^\s]+$/.test(trimmed) && !/^[a-z]+:/i.test(trimmed) ? `https://${trimmed}` : trimmed);
}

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
