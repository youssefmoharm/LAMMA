import { useTranslations } from "next-intl";
import type { Collection } from "@/features/catalogue";
import { coveringLink } from "@/features/products/card-frame";
import { Link } from "@/i18n/navigation";
import { CollectionCover } from "./collection-cover";

export function CollectionCard({ collection }: { collection: Collection }) {
  const t = useTranslations("collections");
  return (
    <article className="group relative">
      <CollectionCover photos={collection.covers} />
      <div className="mt-4 flex items-baseline justify-between gap-4">
        <h2 className="display min-w-0 truncate py-0.5 text-2xl group-hover:underline group-hover:decoration-accent group-hover:decoration-4 group-hover:underline-offset-8">
          <Link href={`/collections/${collection.id}`} className={coveringLink}><bdi>{collection.name}</bdi></Link>
        </h2>
        <p className="shrink-0 text-sm text-text-muted">{t("count", { count: collection.count })}</p>
      </div>
    </article>
  );
}
