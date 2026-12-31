import type { ReactNode } from "react";
import type { ProductSummary } from "@/features/catalogue";
import { coveringLink } from "@/features/products/card-frame";
import { PriceTag } from "@/features/products/price";
import { ProductImage } from "@/features/products/product-image";
import { SaveButton } from "@/features/products/save-button";
import { Link } from "@/i18n/navigation";
import { productPath } from "@/lib/paths";

type Props = {
  products: ProductSummary[];
  /** An icon button for the owner, in the corner across from the star. Left out where others look at the board. */
  action?: (product: ProductSummary) => ReactNode;
};

/** From this many on, computers show six to a row instead of four. */
const manyFrom = 9;

/** Which photos are twice the size: the first, then one in each further nine, which together fill whole rows. */
const isLarge = (index: number, count: number) =>
  index < 9 ? index === 0 && count > 1 : index % 9 === 2 && index + 7 <= count;

/** Photos pinned close together, with only a name and a price under each. The first in the list is the largest. */
export function MoodBoard({ products, action }: Props) {
  const many = products.length >= manyFrom;
  return (
    <ul className={`bleed grid grid-flow-dense grid-cols-2 gap-1.5 bg-surface-muted p-1.5 sm:mx-0 sm:rounded-sm sm:gap-2 sm:p-2 md:grid-cols-4 ${many ? "lg:grid-cols-6" : ""}`}>
      {products.map((product, index) => {
        const large = isLarge(index, products.length);
        return (
          <li key={product.id} className={`min-w-0 ${large ? "col-span-2 row-span-2" : ""}`}>
            <Pin product={product} large={large} eager={index < 5} action={action?.(product)} />
          </li>
        );
      })}
    </ul>
  );
}

function Pin({ product, large, eager, action }: { product: ProductSummary; large: boolean; eager: boolean; action?: ReactNode }) {
  return (
    <article className="group relative flex h-full flex-col rounded-[2px] bg-background">
      <div className="relative aspect-4/5 min-h-0 flex-1 overflow-hidden rounded-t-[2px]">
        <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.02]">
          <ProductImage
            photo={product.photo}
            sizes={large ? "(min-width: 48rem) 50vw, 100vw" : "(min-width: 64rem) 20vw, (min-width: 48rem) 25vw, 50vw"}
            eager={eager}
            dimmed={!product.isListed || product.availability === "out_of_stock"}
          />
        </div>
        <div className="absolute end-1.5 top-1.5 z-10"><SaveButton product={product} /></div>
        {action && <div className="absolute start-1.5 top-1.5 z-10">{action}</div>}
      </div>
      <div className="px-3 pt-2 pb-2">
        <h3 className={`truncate leading-6 ${large ? "font-semibold" : "text-sm"}`}>
          <Link href={productPath(product)} className={coveringLink}><bdi>{product.title}</bdi></Link>
        </h3>
        <div className={large ? "" : "text-sm"}><PriceTag price={product.price} /></div>
      </div>
    </article>
  );
}
