import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProductImage } from "@/features/products/product-image";
import { grid } from "@/features/products/product-grid";
import { Link } from "@/i18n/navigation";
import type { Find } from "./data";

/** What somebody added by link, as they describe it. There is no page for it on LAMMA, so the card opens the store. */
function FindCard({ find, eager }: { find: Find; eager: boolean }) {
  const t = useTranslations("sharing");
  const { title, photo, brand, url, store } = find;
  return (
    <article className="group relative flex h-full flex-col">
      <div className="aspect-4/5 overflow-hidden rounded-sm bg-surface-muted">
        <div className="size-full transition-transform duration-300 group-hover:scale-[1.02]"><ProductImage photo={photo} eager={eager} /></div>
      </div>
      <div className="pt-3">
        {brand?.slug ? (
          <Link href={`/brand/${brand.slug}`} className="relative z-10 inline-block max-w-full truncate py-0.5 text-sm font-semibold text-brand hover:underline hover:underline-offset-4">
            <bdi>{brand.name}</bdi>
          </Link>
        ) : brand && <p className="truncate py-0.5 text-sm font-semibold"><bdi>{brand.name}</bdi></p>}
        <h3 className="line-clamp-2 text-[0.9375rem] leading-snug [overflow-wrap:anywhere]">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="after:absolute after:inset-0 after:rounded-sm focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand"
          >
            <bdi>{title}</bdi>
            <span className="sr-only"> {t("newTab")}</span>
          </a>
        </h3>
        <p className="mt-1 flex items-center justify-between gap-2 text-sm text-text-muted">
          <bdi dir="ltr" className="min-w-0 truncate">{store}</bdi>
          <ArrowUpRight className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        </p>
        <Link
          href={{ pathname: "/add", query: { link: url } }}
          rel="nofollow"
          prefetch={false}
          aria-label={t("addLabel", { product: title })}
          className="relative z-10 -ms-1 inline-flex min-h-11 items-center rounded-md px-1 text-sm font-semibold text-brand hover:underline hover:underline-offset-4"
        >
          {t("add")}
        </Link>
      </div>
    </article>
  );
}

export function FindGrid({ finds, first = false }: { finds: Find[]; first?: boolean }) {
  return (
    <ul className={grid}>
      {finds.map((find, index) => <li key={find.id} className="min-w-0"><FindCard find={find} eager={first && index < 4} /></li>)}
    </ul>
  );
}
