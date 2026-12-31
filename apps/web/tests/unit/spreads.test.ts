import { expect, it } from "vitest";
import { arrange, starts, type Start } from "@/features/products/spreads";

/** Cells taken on a screen with this many columns. */
function cells(count: number, start: Start, prefix: "" | "md:" | "lg:"): number {
  return arrange(count, start).reduce((sum, { className }) => {
    const span = (name: string, widths: string[]) => {
      for (const width of widths) {
        const found = className.split(" ").map((item) => new RegExp(`^${width}${name}-span-(\\d+)$`).exec(item)?.[1]).find(Boolean);
        if (found) return Number(found);
      }
      return 1;
    };
    const widths = prefix === "lg:" ? ["lg:", "md:", ""] : prefix === "md:" ? ["md:", ""] : [""];
    return sum + span("col", widths) * span("row", widths);
  }, 0);
}

it("gives every card one place", () => {
  for (const start of Object.keys(starts) as Start[]) for (let count = 0; count <= 60; count++) expect(arrange(count, start)).toHaveLength(count);
});
it("fills whole rows on every screen, for the lengths that pages use", () => {
  // A page, what follows a cover, and the two parts of the feed with and without one.
  for (const [count, start] of [[24, "page"], [48, "page"], [21, "afterCover"], [45, "afterCover"], [9, "afterCover"], [12, "middle"], [15, "middle"], [39, "middle"]] as const) {
    for (const [prefix, columns] of [["", 2], ["md:", 6], ["lg:", 12]] as const) expect(cells(count, start, prefix) % columns, `${count} from ${start} ${prefix}`).toBe(0);
  }
});
it("keeps earlier cards in place when more are shown", () => {
  expect(arrange(48).slice(0, 24)).toEqual(arrange(24));
});
