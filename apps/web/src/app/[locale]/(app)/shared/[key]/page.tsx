import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ShowMore } from "@/components/show-more";
import { ProductGrid } from "@/features/products/product-grid";
import { getSharedFinds, getSharedProducts, loadShared } from "@/features/sharing/data";
import { FindGrid } from "@/features/sharing/find-grid";
import { describePublicPage } from "@/lib/public-page";
import { readCount, type RawQuery } from "@/lib/query";

type Props = { params: Promise<{ key: string }>; searchParams: Promise<RawQuery> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const [collection, locale, t] = await Promise.all([params.then(({ key }) => loadShared(key)), getLocale(), getTranslations("sharing")]);
  if (!collection) return {};
  const { key, name, cover } = collection;
  return {
    title: name,
    ...describePublicPage({
      locale,
      path: `/shared/${key}`,
      title: name,
      description: t("about", { name: `\u2068${name}\u2069` }),
      image: cover ? { url: `/photo/share/${cover}`, alt: name } : undefined,
    }),
    // For the people it was sent to, not for search engines.
    robots: { index: false, follow: false },
    // The address is the way in, so it is never passed on.
    referrer: "no-referrer",
  };
}

export default async function SharedCollectionPage({ params, searchParams }: Props) {
  const [{ key }, raw, t] = await Promise.all([params, searchParams, getTranslations()]);
  const collection = await loadShared(key);
  if (!collection) notFound();
  const shown = { n: readCount(raw), f: readCount({ n: raw.f }) };
  const [products, finds] = await Promise.all([getSharedProducts(key, shown.n), getSharedFinds(key, shown.f)]);
  const none = products.items.length + finds.items.length === 0;

  return (
    <div className="page">
      <PageHeader title={collection.name} intro={none ? undefined : t("sharing.intro", { count: t("collections.count", { count: collection.count }) })} />
      {none && (
        <EmptyState title={t("sharing.emptyTitle")} text={t("sharing.emptyText")}>
          <ButtonLink href="/discover">{t("discover.title")}</ButtonLink>
        </EmptyState>
      )}
      {products.items.length > 0 && (
        <section>
          <h2 className="sr-only">{t("sharing.listed")}</h2>
          <ProductGrid products={products.items} first />
          <ShowMore query={{ f: String(shown.f) }} shown={shown.n} hasMore={products.hasMore} />
        </section>
      )}
      {finds.items.length > 0 && (
        <section className={products.items.length > 0 ? "mt-20" : ""}>
          <h2 className="display text-title">{t("sharing.finds")}</h2>
          <p className="mt-2 mb-8 max-w-xl text-text-muted">{t("sharing.findsText")}</p>
          <FindGrid finds={finds.items} first={products.items.length === 0} />
          <ShowMore name="f" query={{ n: String(shown.n) }} shown={shown.f} hasMore={finds.hasMore} />
        </section>
      )}
    </div>
  );
}
