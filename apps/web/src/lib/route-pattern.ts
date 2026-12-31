type Params = Record<string, string | string[] | undefined>;

const plain = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

/**
 * A page's address with every changing part replaced by its name, such as
 * `/ar/product/[id]`. Addresses can hold what a person typed, what they saved,
 * or the key to something shared, and the pattern holds none of it. New pages
 * are covered without a list to keep. Only the language stays.
 */
export function routePattern(pathname: string, params: Params): string {
  const names = new Map<string, string>();
  for (const [name, value] of Object.entries(params)) {
    if (name === "locale" || value === undefined) continue;
    for (const part of [value].flat()) names.set(plain(part), Array.isArray(value) ? `[...${name}]` : `[${name}]`);
  }
  const segments = pathname.split("/").map((segment) => names.get(plain(segment)) ?? segment);
  // A long unknown address is one thing, not one for each part.
  return segments.filter((segment, index) => !segment.startsWith("[...") || segment !== segments[index - 1]).join("/") || "/";
}
