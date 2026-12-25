import { expect, it } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";

type Tree = { [key: string]: string | Tree };
const flatten = (tree: Tree, prefix = ""): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[prefix + key, value] as [string, string]] : flatten(value, `${prefix}${key}.`));
const placeholders = (text: string) => [...new Set(text.match(/\{(\w+)(?=[},])/g))].sort();

const arabic = new Map(flatten(ar));
const english = new Map(flatten(en));

it("has the same keys in both languages", () => {
  expect([...arabic.keys()].sort()).toEqual([...english.keys()].sort());
});
it("keeps the same placeholders", () => {
  for (const [key, text] of english) expect(placeholders(arabic.get(key) ?? ""), key).toEqual(placeholders(text));
});
it("always writes the Arabic name with its marks", () => {
  const bare = [...arabic].filter(([, text]) => /(^|[\s«])(?:و|ل|ب)?لمة(?=$|[\s:.،؟])/u.test(text));
  expect(bare).toEqual([]);
});
