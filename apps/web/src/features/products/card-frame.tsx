import type { ReactNode } from "react";
import { ProductImage } from "./product-image";
import type { CardSize } from "./spreads";

type Props = {
  size: CardSize;
  photo: string | null;
  eager?: boolean;
  dimmed?: boolean;
  /** One short fact over the photo. */
  badge?: string | null;
  /** The save button. It sits above the link that covers the card. */
  corner: ReactNode;
  children: ReactNode;
};

// A large card shares its rows with two small ones, so its photo takes whatever
// height they leave. The cover's photo runs to the screen's edges on phones.
const cards: Record<CardSize, { card: string; photo: string; sizes?: string }> = {
  cover: {
    card: "md:col-span-full md:col-start-1 md:row-span-2 md:row-start-1 md:grid md:grid-cols-subgrid md:grid-rows-subgrid",
    photo: "bleed md:row-span-2 md:mx-0 md:rounded-sm",
    sizes: "(min-width: 48rem) 50vw, 100vw",
  },
  large: { card: "flex h-full flex-col md:min-h-0", photo: "rounded-sm md:aspect-auto md:min-h-0 md:flex-1", sizes: "(min-width: 64rem) 50vw, (min-width: 48rem) 66vw, 100vw" },
  medium: { card: "", photo: "rounded-sm", sizes: "(min-width: 48rem) 33vw, 100vw" },
  small: { card: "", photo: "rounded-sm" },
};
const words: Record<CardSize, string> = { cover: "pt-4 md:pt-0", large: "pt-3", medium: "pt-3", small: "pt-3" };

/** What every product card shares: the 4:5 photo, the star over it, and the words. */
export function CardFrame({ size, photo, eager = false, dimmed = false, badge, corner, children }: Props) {
  const style = cards[size];
  return (
    // The title's link covers the whole card. Anything else that can be
    // pressed sits above it.
    <article className={`group relative ${style.card}`}>
      <div className={`relative aspect-4/5 overflow-hidden bg-surface-muted ${style.photo}`}>
        <div className={`size-full transition-transform duration-300 group-hover:scale-[1.02] ${size === "large" ? "md:absolute md:inset-0" : ""}`}>
          <ProductImage photo={photo} sizes={style.sizes} eager={eager} dimmed={dimmed} />
        </div>
        {badge && <p className="absolute start-0 bottom-0 bg-background px-2.5 py-1 text-xs font-semibold">{badge}</p>}
        <div className="absolute end-2 top-2 z-10">{corner}</div>
      </div>
      <div className={`min-w-0 ${words[size]}`}>{children}</div>
    </article>
  );
}

/** Covers the card, so that all of it opens the product. */
export const coveringLink =
  "after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand";

/** At least 24px high, the least a separate link needs. */
export const brandLink = "relative z-10 inline-block max-w-full truncate py-0.5 font-semibold leading-6 text-brand hover:underline hover:underline-offset-4";

export const titleStyles: Record<CardSize, string> = {
  cover: "display mt-1 line-clamp-4 text-title md:line-clamp-3",
  large: "line-clamp-2 text-xl font-semibold leading-snug",
  medium: "line-clamp-2 text-lg leading-snug",
  small: "line-clamp-2 text-[0.9375rem] leading-snug",
};
