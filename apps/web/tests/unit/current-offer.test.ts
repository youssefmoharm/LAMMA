import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchFailure } from "@/lib/links/safe-fetch";
import { readPage } from "@/lib/links/read-page";
import { catalogueHost } from "@/lib/stores/cached";
import { findByLink } from "@/lib/stores/catalogue";
import { isPlausible, readCurrentOffer } from "@/lib/stores/current-offer";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://lamma.example" } }));
vi.mock("@/lib/stores/cached", () => ({ catalogueHost: vi.fn() }));
vi.mock("@/lib/stores/catalogue", () => ({ findByLink: vi.fn() }));
vi.mock("@/lib/links/read-page", () => ({ readPage: vi.fn() }));
const link = "https://shop.example/products/tee";
const page = (path: string, found: object) => vi.mocked(readPage).mockResolvedValue({ url: new URL(path, link), found, canonical: link } as never);
const listed = (price: object | null, inStock = true) => vi.mocked(findByLink).mockResolvedValue({ price, inStock } as never);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(catalogueHost).mockResolvedValue({ host: "shop.example" });
});

describe("what a store says now", () => {
  it("takes the catalogue's word, with the discount, and leaves the page alone", async () => {
    listed({ amount: 500, original: 700, currency: "EGP", from: false });
    expect(await readCurrentOffer(link, "ar")).toEqual({ price: 500, original: 700, currency: "EGP", availability: "in_stock" });
    expect(readPage).not.toHaveBeenCalled();
  });
  it("names no price when sizes differ", async () => {
    listed({ amount: 500, original: null, currency: "EGP", from: true }, false);
    expect(await readCurrentOffer(link, "ar")).toEqual({ price: null, original: null, currency: null, availability: "out_of_stock" });
  });
  it("reads the page when there is no catalogue, or the product is not in it", async () => {
    vi.mocked(findByLink).mockResolvedValue(null);
    page("/products/tee", { price: 450, currency: "EGP", availability: "unknown" });
    expect(await readCurrentOffer(link, "ar")).toEqual({ price: 450, original: null, currency: "EGP", availability: "unknown" });
  });
  it("does not ask a second way after a refusal", async () => {
    vi.mocked(findByLink).mockRejectedValue(new FetchFailure("blocked"));
    expect(await readCurrentOffer(link, "ar")).toEqual({ failure: "blocked" });
    expect(readPage).not.toHaveBeenCalled();
  });
  it("counts being sent to the front page as gone", async () => {
    vi.mocked(findByLink).mockResolvedValue(null);
    page("/", { price: null, currency: null, availability: "unknown" });
    expect(await readCurrentOffer(link, "ar")).toEqual({ failure: "not_found" });
  });
  it("wants a person for a price that is hard to believe", () => {
    const before = { price: 900, currency: "EGP" };
    expect(isPlausible(before, { price: 450, currency: "EGP" })).toBe(true);
    expect(isPlausible(before, { price: 9, currency: "EGP" })).toBe(false);
    expect(isPlausible(before, { price: 900, currency: "USD" })).toBe(false);
  });
});
