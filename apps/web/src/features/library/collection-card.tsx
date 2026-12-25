import { useTranslations } from "next-intl";
import { BrandSymbol } from "@/components/logo";
import type { Collection } from "@/features/catalogue";
import { ProductImage } from "@/features/products/product-image";
import { Link } from "@/i18n/navigation";

/** The cover is made of the products inside: one large, up to two beside it. */
export function CollectionCard({ collection }: { collection: Collection }) {
  const t = useTranslations("collections");
  const [first, ...rest] = collection.covers;
  return (
    <article className="group relative">
      <div aria-hidden="true" className="flex aspect-4/3 gap-0.5 overflow-hidden rounded-sm bg-surface-muted">
        {first ? (
          <>
            <div className="min-w-0 flex-2"><ProductImage photo={first} compact /></div>
            {rest.length > 0 && (
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                {rest.map((photo) => <div key={photo} className="min-h-0 flex-1"><ProductImage photo={photo} sizes="(min-width: 64rem) 12vw, 33vw" compact /></div>)}
              </div>
            )}
          </>
        ) : (
          <div className="grid flex-1 place-items-center"><BrandSymbol className="h-14 w-auto opacity-60" /></div>
        )}
      </div>
      <h2 className="mt-3 truncate text-lg font-semibold leading-snug group-hover:underline group-hover:underline-offset-4">
        <Link href={`/collections/${collection.id}`} className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand">
          <bdi>{collection.name}</bdi>
        </Link>
      </h2>
      <p className="text-sm text-text-muted">{t("count", { count: collection.count })}</p>
    </article>
  );
}
