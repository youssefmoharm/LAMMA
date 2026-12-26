import { canonicalUrl, findLink, parsePublicUrl, siteDomain, slugify } from "@lamma/core/urls";
import { brandSchema, fieldErrors, productSchema } from "@lamma/core/validation";
import { describe, expect, it } from "vitest";
import { formatDate, formatPrice } from "@/lib/format";
import { readAmount, readCount, readQuery, without } from "@/lib/query";

describe("public links", () => {
  it.each([
    "javascript:alert(1)", "ftp://shop.com/a", "https://user:pw@shop.com/", "https://shop.com:8443/", "http://127.0.0.1/",
    "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://localhost/", "http://printer.local/", "https://shop/",
    "http://metadata.google.internal/", "not a link", "", `https://shop.com/${"a".repeat(2048)}`,
  ])("refuses %s", (value) => expect(parsePublicUrl(value)).toBeNull());

  it("accepts shops, including Arabic domains", () => {
    expect(parsePublicUrl(" https://www.Shop.com.eg/p/1 ")?.hostname).toBe("www.shop.com.eg");
    expect(parsePublicUrl("https://متجر.مصر/")?.hostname).toMatch(/^xn--.+\.xn--wgbh1c$/);
  });

  it("recognises one product behind different links", () => {
    const canonical = (value: string) => canonicalUrl(parsePublicUrl(value)!);
    expect(canonical("http://shop.com/p/1/?utm_source=ig&size=m&color=red&fbclid=x#reviews")).toBe("https://shop.com/p/1?color=red&size=m");
    expect(canonical("https://shop.com/p/1?color=red&size=m")).toBe("https://shop.com/p/1?color=red&size=m");
    expect(canonical("https://shop.com")).toBe("https://shop.com/");
    expect(siteDomain(new URL("https://www.shop.com/a"))).toBe("shop.com");
  });

  it("makes readable addresses", () => {
    expect(slugify("  Café & Co. ")).toBe("cafe-co");
    expect(slugify("Levi's")).toBe("levis");
    expect(slugify("لَمّة")).toBe("");
  });
});

const product = {
  id: null, url: "https://www.shop.com/p/1?utm_source=x", title: "Tote", description: "", brandId: "", merchantName: "Shop", price: "1250.50",
  originalPrice: "", currency: "egp", availability: "in_stock", checkedNow: true, images: "https://a.com/1.jpg\nhttps://a.com/1.jpg", releasedOn: "",
  status: "published", featured: false, categoryIds: [],
};

describe("staff forms", () => {
  it("reads a product", () => {
    expect(productSchema.parse(product)).toMatchObject({
      price: 1250.5, originalPrice: null, currency: "EGP", description: null, brandId: null, releasedOn: null,
      productUrl: product.url, canonicalUrl: "https://shop.com/p/1", merchantDomain: "shop.com", images: ["https://a.com/1.jpg"],
    });
  });
  it.each([
    [{ originalPrice: "1250.50" }, "originalPrice", "originalPrice"],
    [{ price: "", originalPrice: "100" }, "originalPrice", "originalPrice"],
    [{ price: "12,50" }, "price", "price"],
    [{ price: "-1" }, "price", "price"],
    [{ url: "http://10.0.0.1/x" }, "url", "url"],
    [{ images: "http://a.com/1.jpg" }, "images", "imageUrls"],
    [{ releasedOn: "2026-02-30" }, "releasedOn", "date"],
  ])("refuses %o", (change, field, message) => {
    const result = productSchema.safeParse({ ...product, ...change });
    expect(result.success ? {} : fieldErrors(result.error)).toEqual({ [field]: message });
  });
  it("makes a brand's address from its name, and asks when it can't", () => {
    const brand = { id: null, name: "Nile Wear", nameAr: "", slug: "", websiteUrl: "https://www.nile.com", descriptionEn: "", descriptionAr: "", origin: "EG", status: "pending", verified: false, featured: false, categoryIds: [] };
    expect(brandSchema.parse(brand)).toMatchObject({ slug: "nile-wear", domain: "nile.com", websiteUrl: "https://www.nile.com/" });
    const arabic = brandSchema.safeParse({ ...brand, name: "النيل" });
    expect(arabic.success ? {} : fieldErrors(arabic.error)).toEqual({ slug: "slug" });
  });
});

describe("prices and dates", () => {
  const plain = (value: string) => value.replace(/[\u200e\u200f]/g, "").replace(/\u00a0/g, " ");
  it("reads naturally in both languages", () => {
    expect(plain(formatPrice(2450, "EGP", "en"))).toBe("EGP 2,450");
    expect(plain(formatPrice(99.5, "EGP", "en"))).toBe("EGP 99.50");
    expect(plain(formatPrice(2450, "EGP", "ar"))).toBe("2,450 ج.م.");
    expect(plain(formatDate(new Date("2026-12-24T23:30:00Z"), "ar"))).toBe("25 ديسمبر 2026");
  });
});

describe("list addresses", () => {
  it("keeps only known values and bounds the count", () => {
    expect(readQuery({ q: "  bag ", brand: ["a", "b"], sort: "", evil: "x" }, ["q", "brand", "sort"])).toEqual({ q: "bag", brand: "a" });
    expect([undefined, "abc", "-5", "25", "99999"].map((n) => readCount({ n }))).toEqual([24, 24, 24, 48, 240]);
    expect(["12", "1e9", "-1", "", undefined].map(readAmount)).toEqual([12, undefined, undefined, undefined, undefined]);
    expect(without({ a: "1", b: "2" }, "a")).toEqual({ b: "2" });
  });
});

it("finds the link in what people paste and share", () => {
  expect(findLink("Look at this: https://shop.example/a?b=1. Nice!")).toBe("https://shop.example/a?b=1");
  expect(findLink("شوف ده (https://shop.example/a)؟")).toBe("https://shop.example/a");
  expect(findLink(" shop.example/a ")).toBe("https://shop.example/a");
  expect(findLink("just words")).toBe("just words");
  expect(findLink("javascript:alert(1.2)")).toBe("javascript:alert(1.2)");
});
