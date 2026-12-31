/** How prominent a card is. `cover` opens a page, `large` anchors a spread, `medium` sits three to a row. */
export type CardSize = "cover" | "large" | "medium" | "small";
export type Place = { size: CardSize; className: string };

// Three layouts take turns, so that a long list reads like pages rather than a
// table. Each fills its rows completely on every screen: two columns on phones,
// six on tablets and twelve on computers. Cards never change order.
const small = "md:col-span-3 lg:col-span-3";
const beside = "md:col-span-2 lg:col-span-3";
const large = "col-span-2 md:col-span-4 md:row-span-2 lg:col-span-6";

const place = (size: CardSize, className: string): Place => ({ size, className });
const trio = [
  place("medium", "col-span-2 md:col-span-2 lg:col-span-4"),
  place("medium", "md:col-span-2 lg:col-span-4"),
  place("medium", "md:col-span-2 lg:col-span-4"),
];
const row = [0, 1, 2, 3].map(() => place("small", small));
const largeFirst = [place("large", large), place("small", beside), place("small", beside), place("small", small), place("small", small)];
const largeLast = [place("small", small), place("small", small), place("large", large), place("small", beside), place("small", beside)];

/** One turn is 24 cards, the length of a page. */
const turn = [largeFirst, trio, row, largeLast, trio, row];

/** Where in the turn a list begins, so that neighbouring lists do not open alike. */
export const starts = { page: 0, afterCover: 2, middle: 4 } as const;
export type Start = keyof typeof starts;

/** A place for each of `count` cards. What is left at the end goes into the fullest rows it can make. */
export function arrange(count: number, start: Start = "page"): Place[] {
  const places: Place[] = [];
  for (let index = starts[start]; places.length < count; index++) {
    const left = count - places.length;
    const next = turn[index % turn.length]!;
    if (next.length <= left) places.push(...next);
    else if (left === trio.length) places.push(...trio);
    else places.push(...row.slice(0, left));
  }
  return places;
}
