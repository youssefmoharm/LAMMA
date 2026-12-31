import { describe, expect, it } from "vitest";
import { productSchema } from "@/features/products/product-schema";
import { productIdOf, productPath } from "@/lib/paths";
import { describePublicPage, summarize } from "@/lib/public-page";

const id = "35e608e9-5955-4c0f-a41d-dc8640cec682";

describe("product addresses", () => {
  const product = { id, title: "Linen Dress, midi", isPersonal: false, brand: { slug: "sample-linen" } };
  it("reads as words and ends in the id", () => expect(productPath(product)).toBe(`/product/linen-dress-midi-${id}`));
  it("uses the brand when the title has no Latin letters", () => expect(productPath({ ...product, title: "فستان كتان" })).toBe(`/product/sample-linen-${id}`));
  it("is the id alone when there are no words at all", () => expect(productPath({ ...product, title: "فستان", brand: null })).toBe(`/product/${id}`));
  it("never carries what a shopper typed for themselves", () => expect(productPath({ ...product, isPersonal: true })).toBe(`/product/${id}`));
  it.each([[id, id], [`linen-dress-${id}`, id], [`x${id}`, null], [`${id}-more`, null], ["linen-dress", null], [`<b>-${id}`, null]])("finds the id in %s", (value, found) => {
    expect(productIdOf(value)).toBe(found);
  });
});

describe("product facts for search engines", () => {
  const price = { amount: 1450, original: null, currency: "EGP", checkedAt: new Date(), personal: false, stale: false };
  const facts = { title: "Dress", description: null, brand: { slug: null, name: "Linen" }, price, availability: "in_stock" as const, merchant: "Shop", url: "https://shop.example/1" };
  const offer = (changed: Partial<typeof facts> | { price: typeof price | null } | { availability: "unknown" }) =>
    (productSchema({ ...facts, ...changed }, "https://lamma.example/p", []) as { offers?: Record<string, unknown> }).offers;

  it("states a checked price, and who sells it", () => {
    expect(offer({})).toMatchObject({ price: 1450, priceCurrency: "EGP", url: facts.url, seller: { name: "Shop" }, availability: "https://schema.org/InStock" });
  });
  it("leaves out an old, personal or missing price", () => {
    expect(offer({ price: { ...price, stale: true } })).toBeUndefined();
    expect(offer({ price: { ...price, personal: true } })).toBeUndefined();
    expect(offer({ price: null })).toBeUndefined();
  });
  it("does not guess the stock", () => expect(offer({ availability: "unknown" })).not.toHaveProperty("availability"));
});

describe("page descriptions", () => {
  it("names one address per language", () => {
    const { alternates, openGraph } = describePublicPage({ locale: "en", path: "/discover", title: "Discover", description: "Browse" });
    expect(alternates).toEqual({ canonical: "/en/discover", languages: { ar: "/ar/discover", en: "/en/discover", "x-default": "/ar/discover" } });
    expect(openGraph).toMatchObject({ locale: "en_US", alternateLocale: "ar_EG", images: [{ url: "/opengraph-image.png" }] });
  });
  it("cuts long text between words", () => {
    expect(summarize("one\n\n two")).toBe("one two");
    expect(summarize("alpha beta gamma", 12)).toBe("alpha beta…");
    expect(summarize("a".repeat(300))).toHaveLength(160);
  });
});
