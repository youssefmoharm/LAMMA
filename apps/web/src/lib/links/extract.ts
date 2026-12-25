import { canonicalUrl, parsePublicUrl, siteDomain } from "@lamma/core/urls";
import { Parser } from "htmlparser2";

export type Extracted = {
  title: string | null;
  description: string | null;
  brand: string | null;
  price: number | null;
  currency: string | null;
  availability: "unknown" | "in_stock" | "out_of_stock";
  images: string[];
  siteName: string | null;
  /** The page says it is about one product. */
  isProduct: boolean;
};

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const types = (node: Json) => list(node["@type"]).map((type) => String(type).replace(/^.*[/#:]/, ""));

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  let plain = "";
  // Descriptions often carry markup, sometimes escaped twice.
  const parser = new Parser({
    ontext: (part) => { plain += part; },
    onopentagname: (name) => { if (/^(?:br|p|li|div|h\d)$/.test(name)) plain += "\n"; },
  }, { decodeEntities: true });
  parser.end(String(value));
  plain = plain.replace(/[^\S\n]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain || null;
}

/** Reads an amount, or nothing when it could be read two ways. */
export function parseAmount(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  let digits = String(value)
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/٫/g, ".").replace(/٬/g, ",");
  // More than one number, as in a range, is not a price.
  const found = digits.match(/\d(?:[\d.,\s]*\d)?/g);
  if (found?.length !== 1) return null;
  digits = found[0].replace(/\s/g, "");
  const dot = digits.lastIndexOf("."), comma = digits.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) {
    digits = dot > comma ? digits.replace(/,/g, "") : digits.replace(/\./g, "").replace(",", ".");
  } else if (comma >= 0) {
    digits = /^\d{1,3}(?:,\d{3})+$/.test(digits) ? digits.replace(/,/g, "") : digits.replace(",", ".");
  } else if (/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(digits) && !/\.0+$/.test(digits)) {
    return null; // "1.250" is 1250 in some shops and 1.25 in others.
  }
  const amount = Number(digits);
  return Number.isFinite(amount) && amount > 0 && amount < 1e10 ? Math.round(amount * 100) / 100 : null;
}

export function parseCurrency(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) return code;
  return /^(?:L\.?E\.?|E£|£E|ج\.?\s?م\.?|جنيه)$/.test(code) ? "EGP" : null;
}

function parseAvailability(value: unknown): Extracted["availability"] {
  const word = String(value ?? "").replace(/^.*[/#]/, "").replace(/[\s_-]/g, "").toLowerCase();
  if (["instock", "onlineonly", "limitedavailability", "available"].includes(word)) return "in_stock";
  if (["outofstock", "soldout", "discontinued", "oos"].includes(word)) return "out_of_stock";
  return "unknown";
}

type Offer = { price: number | null; currency: string | null; availability: Extracted["availability"] };

function readOffers(product: Json): Offer[] {
  const read = (value: unknown, currency: string | null): Offer[] =>
    list(value).filter(isObject).flatMap((offer) => {
      const [detail] = list(offer.priceSpecification).filter(isObject);
      const own = parseCurrency(offer.priceCurrency ?? detail?.priceCurrency) ?? currency;
      if (types(offer).includes("AggregateOffer")) {
        const inner = read(offer.offers, own);
        if (inner.length) return inner;
        const low = parseAmount(offer.lowPrice), high = parseAmount(offer.highPrice ?? offer.lowPrice);
        return [{ price: low === high ? low : null, currency: own, availability: parseAvailability(offer.availability) }];
      }
      return [{ price: parseAmount(offer.price ?? detail?.price), currency: own, availability: parseAvailability(offer.availability) }];
    });
  return [...read(product.offers, null), ...list(product.hasVariant).filter(isObject).flatMap((variant) => read(variant.offers, null))];
}

/** One price only if every size and colour costs the same. */
function settle(offers: Offer[]): Offer {
  const priced = offers.filter((offer) => offer.price !== null && offer.currency !== null);
  const [first] = priced;
  const same = first && priced.every((offer) => offer.price === first.price && offer.currency === first.currency);
  const stock = offers.map((offer) => offer.availability);
  return {
    price: same ? first.price : null,
    currency: same ? first.currency : null,
    availability: stock.includes("in_stock") ? "in_stock"
      : stock.length > 0 && stock.every((item) => item === "out_of_stock") ? "out_of_stock" : "unknown",
  };
}

/** Top-level nodes only: a product inside a list is somebody else's page. */
function findProduct(blocks: string[]): Json | null {
  const nodes = blocks.flatMap((block): unknown[] => {
    try {
      return list(JSON.parse(block.trim().replace(/^<!--|-->$/g, "")));
    } catch {
      return [];
    }
  }).filter(isObject).flatMap((node) => [node, ...list(node["@graph"]), ...list(node.mainEntity)]).filter(isObject);
  return nodes.find((node) => types(node).some((type) => type === "Product" || type === "ProductGroup" || type === "IndividualProduct")) ?? null;
}

const imageLinks = (value: unknown): unknown[] =>
  list(value).flatMap((item) => (isObject(item) ? list(item.url ?? item.contentUrl) : [item]));

function photos(values: unknown[], base: URL): string[] {
  const seen = new Map<string, string>();
  for (const value of values) {
    if (typeof value !== "string" || !value.trim()) continue;
    const link = URL.parse(value.trim(), base);
    if (link) link.protocol = "https:";
    const url = link && parsePublicUrl(link.toString());
    // The same file is often listed at several sizes.
    if (url && !/\.svg$/i.test(url.pathname) && !seen.has(url.host + url.pathname)) seen.set(url.host + url.pathname, url.toString());
  }
  return [...seen.values()].slice(0, 8);
}

function decode(body: Buffer, contentType: string): string {
  const label = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.toString("latin1", 0, 2048))?.[1];
  try {
    return new TextDecoder(label ?? "utf-8").decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

/**
 * Reads what a page states about itself: structured product data first, then
 * Open Graph, then the plain title. Nothing is guessed, and anything unclear
 * is left out for the shopper to fill in.
 */
export function extract(body: Buffer, contentType: string, url: URL): { found: Extracted; canonical: string } {
  const meta = new Map<string, string[]>();
  const blocks: string[] = [];
  let title = "", canonical: string | undefined, inside: "title" | "data" | null = null;
  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === "meta" && attributes.content) {
        const key = (attributes.property ?? attributes.name)?.toLowerCase();
        if (key) meta.set(key, [...(meta.get(key) ?? []), attributes.content]);
      } else if (name === "link" && attributes.rel?.toLowerCase() === "canonical") {
        canonical ??= attributes.href;
      } else if (name === "title" && !title) {
        inside = "title";
      } else if (name === "script" && attributes.type?.toLowerCase().startsWith("application/ld+json")) {
        inside = "data";
        blocks.push("");
      }
    },
    ontext(part) {
      if (inside === "title") title += part;
      else if (inside === "data") blocks[blocks.length - 1] += part;
    },
    onclosetag: () => { inside = null; },
  }, { decodeEntities: true });
  parser.end(decode(body, contentType));

  const tag = (...names: string[]) => names.map((name) => meta.get(name)?.[0]).find(Boolean);
  const product = findProduct(blocks);
  let offer = settle(product ? readOffers(product) : []);
  if (offer.price === null && !product) {
    const price = parseAmount(tag("product:price:amount", "og:price:amount", "product:sale_price:amount"));
    const currency = parseCurrency(tag("product:price:currency", "og:price:currency", "product:sale_price:currency"));
    const stated = price !== null && currency !== null;
    offer = { price: stated ? price : null, currency: stated ? currency : null, availability: parseAvailability(tag("product:availability", "og:availability")) };
  }

  const siteName = text(tag("og:site_name", "application-name"), 120);
  let name = text(product?.name, 300) ?? text(tag("og:title", "twitter:title"), 300) ?? text(title, 300);
  // "Linen dress | Some Shop": the shop is not part of the name.
  if (name && siteName && !product?.name) {
    const cut = name.replace(/\s+[|–—·-]\s+([^|–—·]+)$/, (whole, tail: string) => (tail.trim().toLowerCase() === siteName.toLowerCase() ? "" : whole));
    name = cut || name;
  }
  const maker = list(product?.brand)[0];

  const own = canonical ? URL.parse(canonical, url) : null;
  const checked = own && parsePublicUrl(own.toString());
  // Some shops point every page's canonical link at their front page.
  const usable = checked && siteDomain(checked) === siteDomain(url) && !(checked.pathname === "/" && url.pathname !== "/");
  return {
    found: {
      title: name,
      description: text(product?.description ?? tag("og:description", "description"), 5000),
      brand: text(isObject(maker) ? maker.name : maker ?? tag("product:brand", "og:brand"), 120),
      ...offer,
      images: photos([...imageLinks(product?.image), ...list(product?.hasVariant).filter(isObject).flatMap((variant) => imageLinks(variant.image)),
        ...(meta.get("og:image:secure_url") ?? []), ...(meta.get("og:image") ?? []), tag("twitter:image")], url),
      siteName,
      isProduct: product !== null || /product/.test(tag("og:type") ?? "") || offer.price !== null,
    },
    canonical: canonicalUrl(usable ? checked : url),
  };
}
