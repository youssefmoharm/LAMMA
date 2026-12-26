export type RawQuery = Record<string, string | string[] | undefined>;
export type Query = Record<string, string>;

export const pageSize = 24;
/** The database never returns more than this, so neither does "Show more". */
export const maxItems = 240;

const text = (value: string | string[] | undefined, max = 100): string =>
  (Array.isArray(value) ? value[0] : value)?.trim().slice(0, max) ?? "";

/** Keeps the named parameters that have a value. */
export function readQuery(raw: RawQuery, names: readonly string[]): Query {
  return Object.fromEntries(names.map((name) => [name, text(raw[name])]).filter(([, value]) => value));
}

/** How many items to show: a multiple of the page size, within the limit. */
export function readCount(raw: RawQuery, name = "n"): number {
  const pages = Math.ceil(Number(text(raw[name])) / pageSize);
  return Number.isFinite(pages) ? Math.min(Math.max(pages, 1) * pageSize, maxItems) : pageSize;
}

/** A whole, non-negative amount, or undefined. */
export function readAmount(value: string | undefined): number | undefined {
  return value && /^\d{1,9}$/.test(value) ? Number(value) : undefined;
}

export function without(query: Query, ...names: string[]): Query {
  return Object.fromEntries(Object.entries(query).filter(([name]) => !names.includes(name)));
}
