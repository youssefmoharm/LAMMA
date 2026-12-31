import type { Locale } from "@lamma/core/locales";
import { named, type Ask, type Side, type StoreProduct } from "./catalogue";

// Turns what a shopper is after into a question for a store, and checks the
// answers. A store's own search is generous: asked for a bag it offers baggy
// trousers, and an Arabic word it does not know brings something at random. So
// a product counts only when its title, tags or sections say so.

export type Wish = {
  ask: (storeNames: string) => Ask;
  fits: (product: StoreProduct, storeNames: string) => boolean;
  /** Pages of one store to look through before giving up. */
  maxPages: number;
  /** Set when words were typed: stores name things in the language they are asked in. */
  language?: Locale;
};

/** One spelling for letters that people mix up, as the database's own search does. */
export const fold = (text: string): string =>
  text.toLowerCase().replace(/[\u064b-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[’`]/g, "'");

/** What the store calls it, and what counts as it. `store` is the word to ask for. */
type Term = { store: string; is: (product: StoreProduct, storeNames: string) => boolean };

const has = (pattern: string) => {
  const expression = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "u");
  return (product: StoreProduct) => expression.test(fold(product.about));
};
const side = (value: Side): Term => ({ store: value, is: (product) => product.sides.includes(value) });

// LAMMA's own categories, by their slug. One that is missing here simply has no live products.
const categories: Record<string, Term> = {
  men: side("men"),
  women: side("women"),
  sneakers: { store: "shoes", is: has("shoes?|sneakers?|trainers|boots?|sandals?|slippers?|slides|loafers?|heels|footwear|(?:ال)?(?:جزم|جزمه|احذيه|حذاء|كوتشي|كوتشيات|سنيكرز|صندل|شبشب)") },
  bags: { store: "bag", is: has("(?:hand)?bags?|backpacks?|totes?|clutch(?:es)?|crossbody|(?:ال)?(?:شنط|شنطه|حقيبه|حقائب)") },
  accessories: { store: "accessories", is: has("accessor(?:y|ies)|belts?|scar(?:f|ves)|hats?|caps?|beanies?|wallets?|sunglasses|jewell?ery|necklaces?|bracelets?|earrings?|(?:ال)?(?:اكسسوار|اكسسوارات|حزام|ايشارب|محفظه|نظاره)") },
  sportswear: { store: "sportswear", is: has("sports?|sportswear|active ?wear|gym|workout|running|(?:ملابس )?(?:رياضيه|رياضي)") },
  streetwear: { store: "streetwear", is: has("street ?wear|ستريت ?وير") },
  luxury: { store: "luxury", is: has("luxury|فاخره?") },
};

// Many Egyptian stores list everything in English, and some answer in Arabic
// whatever they are asked in. So either word finds what is named by the other.
const garments: { typed: RegExp; store: string; pattern: string }[] = ([
  ["شنطه|شنط|حقيبه|حقائب", "bag", "(?:hand)?bags?|backpacks?|totes?"],
  ["جزمه|جزم|حذاء|احذيه", "shoes", "shoes?|sneakers?|boots?|loafers?"],
  ["كوتشي|كوتشيات|سنيكرز", "sneakers", "sneakers?|trainers"],
  ["صندل|صنادل", "sandals", "sandals?"],
  ["شبشب|شباشب", "slippers", "slippers?|slides|flip[ -]?flops?"],
  ["سويتشيرت|سويت ?شيرت", "sweatshirt", "sweat ?shirts?"],
  ["هودي|هوديز", "hoodie", "hoodies?"],
  ["تيشيرت|تي ?شيرت|تيشيرتات|تيشرت", "t-shirt", "t[ -]?shirts?|tees?"],
  ["بنطلون|بناطيل|بنطلونات", "pants", "(?:sweat)?pants|trousers|joggers|jeans"],
  ["جينز", "jeans", "jeans|denim"],
  ["فستان|فساتين", "dress", "dress(?:es)?"],
  ["جاكيت|جواكت|جاكت", "jacket", "jackets?|coats?"],
  ["قميص|قمصان", "shirt", "shirts?"],
  ["شورت|شورتات", "shorts", "shorts?"],
  ["جيبه|جيبات|تنوره", "skirt", "skirts?"],
  ["سويتر|بلوفر|بلوفرات", "sweater", "sweaters?|pullovers?|knitwear"],
  ["بلوزه|بلوزات", "blouse", "blouses?|tops?"],
  ["عبايه|عبايات", "abaya", "abayas?"],
  ["شراب|شرابات", "socks", "socks?"],
  ["حزام|احزمه", "belt", "belts?"],
  ["كاب|كابات", "cap", "caps?|hats?"],
] as const).map(([arabic, store, pattern]) => ({
  typed: new RegExp(`(?<![\\p{L}-])(?:(?:ال)?(?:${arabic})|${store}(?:e?s)?)(?![\\p{L}-])`, "u"),
  store,
  pattern: `${pattern}|(?:ال)?(?:${arabic})`,
}));

const escaped = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

/** A word nobody translated. Short ones must match whole, or "bag" would find "baggy". */
function plain(word: string): Term {
  const stem = /^[a-z]{2,}[^s]s$/.test(word) ? word.slice(0, -1) : word.replace(/^ال(?=.{3})/, "");
  const pattern = escaped(stem);
  const inside = has(stem.length >= 5 ? `[\\p{L}\\p{N}]*${pattern}[\\p{L}\\p{N}]*` : `${pattern}(?:e?s)?`);
  return { store: word, is: (product, storeNames) => inside(product) || fold(storeNames).includes(stem) };
}

function readTerms(query: string): Term[] {
  let rest = fold(query);
  const terms: Term[] = [];
  for (const { typed, store, pattern } of garments) {
    if (!typed.test(rest)) continue;
    rest = rest.replace(typed, " ");
    terms.push({ store, is: has(pattern) });
  }
  for (const word of rest.split(/[^\p{L}\p{N}'-]+/u).filter(Boolean).slice(0, 8)) {
    const [only, ...others] = named(word);
    terms.push(only && others.length === 0 ? side(only) : plain(word));
  }
  return terms;
}

export const everything: Wish = { ask: () => ({ query: "" }), fits: () => true, maxPages: 12 };
/** Shown under men's or women's only when the store itself says so. */
export const forSide = (value: Side): Wish => ({ ask: () => ({ query: value }), fits: side(value).is, maxPages: 12 });

export type Search = { query?: string; category?: string; min?: number; max?: number };

/** A search in Discover, or null when live products cannot answer it. */
export function searchWish({ query = "", category, min, max }: Search): Wish | null {
  const own = category ? categories[category] : undefined;
  if (category && !own) return null;
  const terms = [...readTerms(query), ...(own ? [own] : [])];
  return {
    ask: (storeNames) => {
      // The store does not search for its own name.
      const names = fold(storeNames);
      const asked = terms.map((term) => term.store).filter((word) => !names.includes(word));
      return { query: [...new Set(asked)].join(" "), min, max };
    },
    fits: (product, storeNames) =>
      terms.every((term) => term.is(product, storeNames))
      && ((min === undefined && max === undefined)
        || (product.price?.currency === "EGP" && product.price.amount >= (min ?? 0) && product.price.amount <= (max ?? Infinity))),
    maxPages: 3,
    language: query ? (/\p{Script=Arabic}/u.test(query) ? "ar" : "en") : undefined,
  };
}

/** Categories that live products can fill. */
export const liveCategories = Object.keys(categories);
