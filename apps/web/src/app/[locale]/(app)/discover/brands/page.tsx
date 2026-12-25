import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ShowMore } from "@/components/show-more";
import { BrandGrid } from "@/features/brands/brand-card";
import { getCategories, listBrands } from "@/features/catalogue";
import { FilterBar, type Filter } from "@/features/discover/filter-bar";
import { readCount, readQuery, without, type RawQuery } from "@/lib/query";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("directory");
  return { title: t("title") };
}

export default async function BrandDirectoryPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const query = readQuery(raw, ["q", "category", "origin"]);
  const count = readCount(raw);
  const [locale, t, tFilters] = await Promise.all([getLocale(), getTranslations("directory"), getTranslations("filters")]);
  const [categories, brands] = await Promise.all([
    getCategories(locale),
    listBrands(locale, { p_query: query.q, p_category: query.category, p_origin: query.origin }, count),
  ]);
  const filters: Filter[] = [
    { kind: "select", name: "category", label: tFilters("category"), all: tFilters("allCategories"), options: categories.map((item) => ({ value: item.slug, label: item.name })) },
    { kind: "check", name: "origin", value: "EG", label: tFilters("egyptian") },
  ];
  const applied = [
    { name: "category", label: categories.find((item) => item.slug === query.category)?.name },
    { name: "origin", label: query.origin && tFilters("egyptian") },
  ].flatMap(({ name, label }) => (label ? [{ label, without: without(query, name) }] : []));
  const searching = Object.keys(query).length > 0;

  return (
    <div className="page">
      <PageHeader title={t("title")} intro={t("intro")}><ButtonLink href="/add/brand" variant="quiet">{t("add")}</ButtonLink></PageHeader>
      <FilterBar placeholder={t("placeholder")} query={query} filters={filters} applied={applied} />
      {brands.items.length ? (
        <BrandGrid brands={brands.items} />
      ) : (
        <EmptyState title={t(searching ? "noResultsTitle" : "emptyTitle")} text={t(searching ? "noResultsText" : "emptyText")}>
          <ButtonLink href="/add/brand">{t("add")}</ButtonLink>
          {searching && <ButtonLink href="/discover/brands" variant="quiet">{t("clear")}</ButtonLink>}
        </EmptyState>
      )}
      <ShowMore query={query} shown={count} hasMore={brands.hasMore} />
    </div>
  );
}
