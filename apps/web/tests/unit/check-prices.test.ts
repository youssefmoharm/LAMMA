import { beforeEach, expect, it, vi } from "vitest";
import { checkPrices } from "@/features/alerts/check-prices";

type Row = { id: string; url: string; store: string; price: number | null; currency_code: string | null };
const { state } = vi.hoisted(() => ({
  state: { due: [] as unknown[], calls: [] as [string, Record<string, unknown>][], answers: new Map<string, unknown>(), visits: [] as string[] },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://lamma.example" } }));
vi.mock("node:timers/promises", () => ({ setTimeout: async () => undefined }));
vi.mock("@/lib/database", () => ({
  callAsKeeper: async (name: string, args: Record<string, unknown>) => {
    if (name === "keeper_take_products") return state.due;
    state.calls.push([name, args]);
    return name === "keeper_record_price" ? 1 : undefined;
  },
}));
vi.mock("@/lib/stores/current-offer", async (original) => ({
  ...(await original<typeof import("@/lib/stores/current-offer")>()),
  readCurrentOffer: async (url: string) => {
    state.visits.push(url);
    const answer = state.answers.get(url);
    if (answer instanceof Error) throw answer;
    return answer;
  },
}));
vi.mock("@/lib/stores/cached", () => ({}));
vi.mock("@/lib/links/read-page", () => ({}));
vi.mock("@/lib/stores/catalogue", () => ({}));

const due = (store: string, name: string, price: number | null = 1000): Row =>
  ({ id: name, url: `https://${store}/${name}`, store, price, currency_code: price === null ? null : "EGP" });
const offer = (price: number | null, currency: string | null = "EGP") => ({ price, original: null, currency, availability: "in_stock" });
const later = () => Date.now() + 60_000;

beforeEach(() => {
  Object.assign(state, { due: [], calls: [], visits: [] });
  state.answers.clear();
});

it("records what each store says", async () => {
  state.due = [due("a.example", "coat"), due("b.example", "hat", null)];
  state.answers.set("https://a.example/coat", offer(800)).set("https://b.example/hat", offer(50));
  expect(await checkPrices(later())).toEqual({ read: 2, failed: 0, told: 2 });
  expect(state.calls[0]).toEqual(["keeper_record_price", { p_product: "coat", p_price: 800, p_original: null, p_currency: "EGP", p_availability: "in_stock" }]);
});

it("leaves a store that refuses alone, and goes on with the others", async () => {
  state.due = [due("a.example", "one"), due("a.example", "two"), due("b.example", "hat")];
  state.answers.set("https://a.example/one", { failure: "blocked" }).set("https://b.example/hat", offer(900));
  expect(await checkPrices(later())).toEqual({ read: 1, failed: 1, told: 1 });
  expect(state.visits).not.toContain("https://a.example/two");
});

it("goes on after a page that is gone", async () => {
  state.due = [due("a.example", "one"), due("a.example", "two")];
  state.answers.set("https://a.example/one", { failure: "not_found" }).set("https://a.example/two", offer(900));
  expect(await checkPrices(later())).toMatchObject({ read: 1, failed: 1 });
});

it("records nothing it cannot believe", async () => {
  state.due = [due("a.example", "cheap"), due("a.example", "abroad")];
  state.answers.set("https://a.example/cheap", offer(1)).set("https://a.example/abroad", offer(900, "EUR"));
  expect(await checkPrices(later())).toEqual({ read: 0, failed: 2, told: 0 });
  expect(state.calls.map(([name, args]) => [name, args.p_reason])).toEqual([["keeper_price_failed", "implausible"], ["keeper_price_failed", "implausible"]]);
});

it("survives one store breaking, and stops when time is up", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
  state.due = [due("a.example", "one"), due("b.example", "hat")];
  state.answers.set("https://a.example/one", new Error("broken")).set("https://b.example/hat", offer(900));
  expect(await checkPrices(later())).toMatchObject({ read: 1 });
  state.visits = [];
  await checkPrices(Date.now() - 1);
  expect(state.visits).toEqual([]);
  quiet.mockRestore();
});
