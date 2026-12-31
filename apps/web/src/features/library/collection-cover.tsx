import { ProductImage } from "@/features/products/product-image";

const slots = [0, 1, 2, 3, 4];

/** A small board of what is inside: one large photo and four beside it. Empty places show there is room. */
export function CollectionCover({ photos }: { photos: string[] }) {
  return (
    <div aria-hidden="true" className="grid aspect-8/5 grid-cols-4 grid-rows-2 gap-1 overflow-hidden rounded-sm bg-surface-muted p-1 sm:gap-1.5 sm:p-1.5">
      {slots.map((slot) => {
        const photo = photos[slot];
        return (
          <div key={photo ?? slot} className={`min-h-0 min-w-0 overflow-hidden rounded-[2px] bg-background ${slot === 0 ? "col-span-2 row-span-2" : ""}`}>
            {photo && <ProductImage photo={photo} sizes={slot === 0 ? "(min-width: 48rem) 24vw, 50vw" : "(min-width: 48rem) 12vw, 25vw"} compact />}
          </div>
        );
      })}
    </div>
  );
}
