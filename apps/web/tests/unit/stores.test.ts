import { createPublicKey, verify, type JsonWebKey } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchFailure, safeFetch } from "@/lib/links/safe-fetch";
import { findCatalogue, readCatalogue, sidesOf } from "@/lib/stores/catalogue";
import { publicKeys, signedHeaders } from "@/lib/stores/identity";

vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://lamma.example", authSecret: "a".repeat(32) } }));
vi.mock("@/lib/links/safe-fetch", async (original) => ({ ...(await original<typeof import("@/lib/links/safe-fetch")>()), safeFetch: vi.fn() }));
const fetched = vi.mocked(safeFetch);
beforeEach(() => void fetched.mockReset());

describe("who a product is for", () => {
  it.each([
    ["Men's Slim Fit T-Shirt", ["women"], ["men"]],
    ["Women's Pleated Skirt", [], ["women"]],
    ["Boxers Pack of 3", ["men-winter-2027", "Sale"], ["men"]],
    ["Crew socks", ["Men", "Women"], ["men", "women"]],
    ["Hoodie", ["boys", "all"], ["kids"]],
    ["قميص كتان", ["رجالي"], ["men"]],
    ["بلوزة حريمي", [], ["women"]],
    ["Garment bag, mental clarity", ["Womenswear"], []],
  ])("%s in %j", (title, sections, sides) => expect(sidesOf(title, sections)).toEqual(sides));
});

describe("a store's catalogue", () => {
  const egp = (amount: number) => ({ amount, currency: "EGP" });
  const item = {
    id: "gid://shopify/Product/1", title: "Men's tee", handle: "tee", url: "https://www.shop.example/products/tee?shclid=1",
    price_range: { min: egp(74900), max: egp(74900) },
    media: [{ type: "video", url: "https://cdn.shopify.com/v.mp4" }, { type: "image", url: "https://cdn.shopify.com/a.jpg?v=1" }],
    variants: [{ price: egp(74900), list_price: egp(99900), availability: { available: true } }],
  };
  const read = async (...products: unknown[]) => {
    fetched.mockResolvedValue({
      url: new URL("https://shop.example"), type: "application/json",
      body: Buffer.from(JSON.stringify({ result: { structuredContent: { products, pagination: { has_next_page: true, cursor: "next" } } } })),
    });
    return readCatalogue("www.shop.example", "men", "ar", null);
  };

  it("reads the price in pounds, the discount and the photo", async () => {
    const { products: [product], next } = await read(item);
    expect(next).toBe("next");
    expect(product).toEqual({
      id: item.id, title: "Men's tee", url: item.url, photo: "https://cdn.shopify.com/a.jpg?v=1", inStock: true, sides: ["men"],
      price: { amount: 749, original: 999, currency: "EGP", from: false },
    });
  });
  it("says so when prices differ, and claims no discount", async () => {
    const { products: [product] } = await read({ ...item, price_range: { min: egp(50000), max: egp(74900) } });
    expect(product?.price).toEqual({ amount: 500, original: null, currency: "EGP", from: true });
  });
  it("never sends anyone to another site, or loads a stranger's photo", async () => {
    const { products: [product] } = await read({ ...item, url: "https://evil.example/x", media: [{ type: "image", url: "https://evil.example/a.jpg" }] });
    expect(product).toMatchObject({ url: "https://www.shop.example/products/tee", photo: null });
  });
  it("skips gift cards and what it cannot read", async () => {
    expect((await read({ ...item, gift_card: true }, { id: 5 }, null)).products).toEqual([]);
  });
  it("shows no price when there is none", async () => {
    expect((await read({ ...item, price_range: undefined })).products[0]?.price).toBeNull();
  });
  it("tells no catalogue from no answer", async () => {
    fetched.mockRejectedValueOnce(new FetchFailure("blocked"));
    expect(await findCatalogue(new URL("https://shop.example"))).toBeNull();
    fetched.mockRejectedValueOnce(new FetchFailure("unreachable"));
    await expect(findCatalogue(new URL("https://shop.example"))).rejects.toThrow("unreachable");
  });
});

it("signs requests so that a store can check them against the published key", () => {
  const headers = signedHeaders(new URL("https://shop.example/api/ucp/mcp"));
  const input = headers["signature-input"]!.replace(/^lamma=/, "");
  const base = [
    '"@authority": shop.example',
    `"signature-agent";key="lamma": "https://lamma.example/.well-known/http-message-signatures-directory"`,
    `"@signature-params": ${input}`,
  ].join("\n");
  const signature = Buffer.from(/^lamma=:(.+):$/.exec(headers.signature!)![1]!, "base64");
  const [key] = publicKeys.keys;
  expect(input).toContain(`keyid="${key!.kid}"`);
  expect(verify(null, Buffer.from(base), createPublicKey({ key: key as JsonWebKey, format: "jwk" }), signature)).toBe(true);
});
