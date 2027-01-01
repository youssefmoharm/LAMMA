import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ShowMore } from "@/components/show-more";
import { getSaved, getSavedFilters } from "@/features/catalogue";
import { FilterBar } from "@/features/discover/filter-bar";
import { CollectButton } from "@/features/library/collect-button";
import { ProductGrid } from "@/features/products/product-grid";
import { LibraryTabs } from "@/features/shell/nav-links";
import { readCount, readQuery, without, type RawQuery } from "@/lib/query";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("saved");
  return { title: t("title") };
}

const id = (value: string | undefined) => (z.uuid().safeParse(value).success ? value : undefined);

export default async function SavedPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const query = readQuery(raw, ["q", "brand", "category", "sort"]);
  const count = readCount(raw);
  const [locale, t, tFilters] = await Promise.all([getLocale(), getTranslations("saved"), getTranslations("filters")]);
  const [options, saved] = await Promise.all([
    getSavedFilters(locale),
    getSaved(locale, { p_query: query.q, p_brand: id(query.brand), p_category: id(query.category), p_sort: query.sort }, count),
  ]);
  const applied = [
    { name: "brand", label: options.brands.find((option) => option.value === query.brand)?.label },
    { name: "category", label: options.categories.find((option) => option.value === query.category)?.label },
  ].flatMap(({ name, label }) => (label ? [{ label, without: without(query, name) }] : []));
  const searching = Object.keys(query).length > 0;

  return (
    <div className="page">
      <PageHeader title={t("title")} />
      <LibraryTabs />
      {(saved.items.length > 0 || searching) && (
        <FilterBar
          placeholder={t("placeholder")}
          query={query}
          applied={applied}
          sorts={[{ value: "newest", label: t("newest") }, { value: "oldest", label: t("oldest") }, ...(["price_asc", "price_desc"] as const).map((value) => ({ value, label: tFilters(value) }))]}
          filters={[
            { kind: "select", name: "brand", label: tFilters("brand"), all: tFilters("allBrands"), options: options.brands },
            { kind: "select", name: "category", label: tFilters("category"), all: tFilters("allCategories"), options: options.categories },
          ]}
        />
      )}
      {saved.items.length ? (
        <ProductGrid products={saved.items} first action={(product) => <CollectButton product={{ id: product.id, title: product.title }} quiet />} />
      ) : searching ? (
        <EmptyState title={t("noResultsTitle")} text={t("noResultsText")}>
          <ButtonLink href="/saved">{t("clear")}</ButtonLink>
        </EmptyState>
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
          <ButtonLink href="/discover">{t("discover")}</ButtonLink>
        </EmptyState>
      )}
      <ShowMore query={query} shown={count} hasMore={saved.hasMore} />
    </div>
  );
}
