import type { ReactNode } from "react";
import { arrange, type CardSize, type Start } from "./spreads";

type Props<Item> = {
  items: Item[];
  /** Draws one card at the size its place asks for. `eager` is for photos that are on screen at once. */
  card: (item: Item, size: CardSize, eager: boolean) => ReactNode;
  start?: Start;
  /** First list on the page: its top row loads at once. */
  first?: boolean;
};

const gaps = "gap-x-3 gap-y-8 sm:gap-x-5 lg:gap-x-6 lg:gap-y-12";

/** Cards of changing sizes, in the order given. */
export function SpreadList<Item extends { id: string }>({ items, card, start = "page", first = false }: Props<Item>) {
  const places = arrange(items.length, start);
  return (
    <ul className={`grid grid-cols-2 md:grid-cols-6 lg:grid-cols-12 ${gaps}`}>
      {items.map((item, index) => {
        const { size, className } = places[index]!;
        return <li key={item.id} className={`min-w-0 ${className}`}>{card(item, size, first && index < 3)}</li>;
      })}
    </ul>
  );
}

/** Fewer than this and a cover would stand beside nothing. */
const coverNeeds = 3;

/**
 * Opens with a cover: the first item's photo at half the page, its name set
 * large, and the next two beside it. The rest follow as spreads.
 */
export function CoverList<Item extends { id: string; photo: string | null }>({ items, card }: Pick<Props<Item>, "items" | "card">) {
  const [lead, ...others] = items;
  if (!lead?.photo || items.length < coverNeeds) return <SpreadList items={items} card={card} first />;
  const following = others.slice(coverNeeds - 1);
  return (
    <>
      <div className="grid gap-y-8 md:grid-cols-2 md:grid-rows-[1fr_auto] md:gap-x-5 lg:gap-x-6">
        {card(lead, "cover", true)}
        <ul className="grid grid-cols-2 gap-x-3 sm:gap-x-5 md:col-start-2 md:row-start-2 lg:gap-x-6">
          {others.slice(0, coverNeeds - 1).map((item) => <li key={item.id} className="min-w-0">{card(item, "small", true)}</li>)}
        </ul>
      </div>
      {following.length > 0 && (
        <div className="mt-8 lg:mt-12">
          <SpreadList items={following} card={card} start="afterCover" />
        </div>
      )}
    </>
  );
}
