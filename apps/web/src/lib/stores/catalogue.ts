import { parsePublicUrl, siteDomain } from "@lamma/core/urls";
import { z } from "zod";
import { env } from "@/lib/env";
import { checkRobots } from "@/lib/links/read-page";
import { FetchFailure, safeFetch } from "@/lib/links/safe-fetch";

// Reads the catalogue that a store itself publishes for shopping apps (the
// Universal Commerce Protocol, which every Shopify store speaks). Its rules
// allow showing the products to shoppers, keeping details for a day and prices
// for ten minutes, and forbid building a lasting copy. So nothing read here is
// written to LAMMA's database, except a product that a shopper saves.

export type Side = "men" | "women" | "kids";
export type StoreProduct = {
  /** The store's own id. */
  id: string;
  title: string;
  url: string;
  /** On the store's photo server, which resizes. */
  photo: string | null;
  price: { amount: number; original: number | null; currency: string; /** Some sizes or colours cost more. */ from: boolean } | null;
  inStock: boolean;
  /** Who the store says it is for. Empty when it does not say. */
  sides: Side[];
  /** Its title and the store's own tags and sections, to check a search against. */
  about: string;
};
export type StorePage = { products: StoreProduct[]; next: string | null };

const words: Record<Side, RegExp> = {
  men: /\b(?:men|mens|man|male|gents?|gentlemen)\b|رجال/i,
  women: /\b(?:women|womens|woman|female|lad(?:y|ies))\b|نسائ|حريم|سيدات/i,
  kids: /\b(?:kids?|boys?|girls?|bab(?:y|ies)|child(?:ren)?|infants?|toddlers?|newborns?)\b|[أا]طفال|ولاد|بنات/i,
};
/** The sides a text names. */
export const named = (text: string): Side[] => (Object.keys(words) as Side[]).filter((side) => words[side].test(text.replace(/_/g, " ")));

/** The title decides if it says. Otherwise the store's own tags and sections do. */
export function sidesOf(title: string, sections: string[]): Side[] {
  const own = named(title);
  return own.length > 0 ? own : [...new Set(sections.flatMap(named))];
}

const money = z.object({ amount: z.number().nonnegative(), currency: z.string().regex(/^[A-Z]{3}$/) });
const productSchema = z.object({
  id: z.string().max(200),
  title: z.string().trim().min(1),
  handle: z.string().optional().catch(undefined),
  url: z.string().optional().catch(undefined),
  gift_card: z.boolean().optional().catch(undefined),
  price_range: z.object({ min: money, max: money }).optional().catch(undefined),
  media: z.array(z.object({ type: z.string().optional(), url: z.string() })).catch([]),
  collections: z.array(z.object({ handle: z.string().catch(""), title: z.string().catch("") })).catch([]),
  tags: z.array(z.string()).catch([]),
  variants: z.array(z.object({
    price: money.optional().catch(undefined),
    list_price: money.optional().catch(undefined),
    availability: z.object({ available: z.boolean() }).optional().catch(undefined),
  })).catch([]),
});

/** Prices come in the currency's smallest unit: 74900 is EGP 749. */
const major = ({ amount, currency }: z.infer<typeof money>): number =>
  amount / 10 ** (new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2);

function toProduct(value: unknown, host: string): StoreProduct | null {
  const parsed = productSchema.safeParse(value);
  if (!parsed.success || parsed.data.gift_card) return null;
  const { id, title, handle, url, price_range: range, media, collections, tags, variants } = parsed.data;
  // Only ever a page on this store's own site.
  const home = new URL(`https://${host}`);
  const own = (link: URL | null) => (link && siteDomain(link) === siteDomain(home) ? link : null);
  const page = own(url ? parsePublicUrl(url) : null) ?? (handle ? new URL(`/products/${encodeURIComponent(handle)}`, home) : null);
  if (!page) return null;
  page.protocol = "https:";
  const photo = media
    .filter((item) => (item.type ?? "image") === "image")
    .map((item) => parsePublicUrl(item.url))
    .find((link) => link && (link.hostname === "cdn.shopify.com" || (own(link) && link.pathname.startsWith("/cdn/shop/"))));
  if (photo) photo.protocol = "https:";
  // The price before a discount, when it is one and the same for everything on sale.
  const before = new Set(variants.map((variant) => variant.list_price?.amount));
  const [list] = variants.map((variant) => variant.list_price);
  const sections = [...tags, ...collections.map((section) => `${section.handle} ${section.title}`)];
  const single = range && range.min.amount === range.max.amount;
  return {
    id,
    title: title.slice(0, 300),
    url: page.toString(),
    photo: photo?.toString() ?? null,
    price: range && range.min.amount > 0
      ? {
          amount: major(range.min),
          original: single && before.size === 1 && list && list.currency === range.min.currency && list.amount > range.min.amount ? major(list) : null,
          currency: range.min.currency,
          from: !single,
        }
      : null,
    inStock: variants.some((variant) => variant.availability?.available),
    sides: sidesOf(title, sections),
    about: [title, ...sections].join(" | ").slice(0, 1500),
  };
}

const options = { accept: "application/json", type: /^application\/(?:[\w.-]+\+)?json/i };
/** Says who is asking and for what. Stores read it to decide what to answer. */
const profileUrl = `${env.siteUrl}/agent-profile.json`;

/** The host that answers for this site's catalogue, or null when it does not publish one. */
export async function findCatalogue(site: URL): Promise<string | null> {
  try {
    const { url, body } = await safeFetch(new URL("/.well-known/ucp", site), { ...options, maxBytes: 200_000, allow: checkRobots });
    return body.includes("dev.ucp.shopping.catalog.search") ? url.hostname : null;
  } catch (error) {
    // Anything but a site that is down means that it has none, or none for LAMMA.
    if (error instanceof FetchFailure && error.reason !== "unreachable") return null;
    throw error;
  }
}

const answerSchema = z.object({
  result: z.object({
    structuredContent: z.object({
      products: z.array(z.unknown()),
      pagination: z.object({ cursor: z.string().optional(), has_next_page: z.boolean() }).optional().catch(undefined),
    }),
  }),
});

async function ask(host: string, name: string, catalog: object) {
  const { body } = await safeFetch(new URL(`https://${host}/api/ucp/mcp`), {
    ...options,
    maxBytes: 12_000_000,
    send: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name, arguments: { meta: { "ucp-agent": { profile: profileUrl } }, catalog } },
    }),
  });
  let answer: unknown;
  try {
    answer = JSON.parse(body.toString("utf8"));
  } catch (error) {
    throw new FetchFailure("wrong_type", { cause: error });
  }
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success) throw new FetchFailure("wrong_type", { cause: parsed.error });
  return parsed.data.result.structuredContent;
}

const pageLength = 24;
const context = (language: string) => ({ address_country: "EG", currency: "EGP", language });

/** What to look for. An empty query lists everything. Amounts are whole pounds. */
export type Ask = { query: string; min?: number; max?: number };

/** One page of what is in stock. */
export async function readCatalogue(host: string, { query, min, max }: Ask, language: string, cursor: string | null): Promise<StorePage> {
  const price = { ...(min !== undefined && { min: min * 100 }), ...(max !== undefined && { max: max * 100 }) };
  const { products, pagination } = await ask(host, "search_catalog", {
    ...(query && { query }),
    filters: { available: true, ...(Object.keys(price).length > 0 && { price }) },
    context: context(language),
    pagination: { limit: pageLength, ...(cursor && { cursor }) },
  });
  return {
    // Some stores still list what has just sold out.
    products: products.map((product) => toProduct(product, host)).filter((product): product is StoreProduct => product?.inStock === true),
    next: (pagination?.has_next_page && pagination.cursor) || null,
  };
}

export async function lookUp(host: string, id: string, language: string): Promise<StoreProduct | null> {
  const { products } = await ask(host, "lookup_catalog", { ids: [id], context: context(language) });
  return products.map((product) => toProduct(product, host)).find((product) => product?.id === id) ?? null;
}

/** The last part of a product's address, which is its name on Shopify. */
const handleOf = (link: URL): string | null => /\/products\/([^/]+)\/?$/.exec(link.pathname)?.[1]?.toLowerCase() ?? null;

/** The product at this address, sold out or not. Stores look products up by id only, so this searches for its name. */
export async function findByLink(host: string, link: URL, language: string): Promise<StoreProduct | null> {
  const handle = handleOf(link);
  if (!handle) return null;
  const { products } = await ask(host, "search_catalog", {
    // Read as a form value, which never fails on a malformed one.
    query: (new URLSearchParams(`name=${handle}`).get("name") ?? "").replace(/-/g, " "), context: context(language), pagination: { limit: pageLength },
  });
  return products.map((product) => toProduct(product, host)).find((product) => product && handleOf(new URL(product.url)) === handle) ?? null;
}
