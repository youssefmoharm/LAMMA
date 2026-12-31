import { describe, expect, it, vi } from "vitest";
import { sidesOf, type StoreProduct } from "@/lib/stores/catalogue";
import { searchWish, type Search } from "@/lib/stores/wish";

vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://lamma.example" } }));

const item = (title: string, sections: string[] = [], amount = 749): StoreProduct => ({
  id: title, title, url: "https://shop.example/products/x", photo: null, inStock: true, sides: sidesOf(title, sections),
  about: [title, ...sections].join(" | "), price: { amount, original: null, currency: "EGP", from: false },
});
const fits = (search: Search, product: StoreProduct, store = "Nile نايل") => searchWish(search)!.fits(product, store);
const asks = (search: Search, store = "Nile نايل") => searchWish(search)!.ask(store).query;

describe("a search among stores", () => {
  it.each([
    ["bag", "Leather bag", true],
    ["bags", "Leather bag", true],
    ["bag", "Baggy sweatpants", false],
    ["hoodie", "Oversized Hoodies", true],
    ["شنطة", "Leather bag", true],
    ["الشنط", "شنطة جلد", true],
    ["شنطة", "Long sleeve top", false],
    ["هودي رجالي", "Men's hoodie", true],
    ["هودي رجالي", "Women's hoodie", false],
    ["تي شيرت", "Boxy T-Shirt", true],
    ["linen dress", "Linen shirt", false],
    ["nile hoodie", "Zip hoodie", true],
    ["نايل", "Anything", true],
    ["hoodie", "هودي ميلتون", true],
    ["dresses", "فستان كتان", true],
    ["shirt", "Skirts", false],
    ["bags", "حقيبة ظهر", true],
    ["(((", "Anything", true],
  ])("%s and %s: %s", (query, title, expected) => expect(fits({ query }, item(title))).toBe(expected));

  it("asks an English store in English, and never for its own name", () => {
    expect(asks({ query: "شنطة حريمي" })).toBe("bag women");
    expect(asks({ query: "Nile hoodie" })).toBe("hoodie");
  });
  it("asks in the language that was typed", () => {
    expect(searchWish({ query: "كتان" })!.language).toBe("ar");
    expect(searchWish({ query: "linen" })!.language).toBe("en");
    expect(searchWish({ category: "women" })!.language).toBeUndefined();
  });
  it("files under a category only what the store says belongs there", () => {
    expect(fits({ category: "sneakers" }, item("Court low-top", ["men-shoes", "Shoes"]))).toBe(true);
    expect(fits({ category: "women" }, item("Plain socks"))).toBe(false);
    expect(searchWish({ category: "made-up" })).toBeNull();
  });
  it("keeps to the price asked for", () => {
    expect(fits({ min: 700, max: 800 }, item("Tee"))).toBe(true);
    expect(fits({ max: 700 }, item("Tee"))).toBe(false);
    expect(fits({ min: 1 }, { ...item("Tee"), price: null })).toBe(false);
  });
});
