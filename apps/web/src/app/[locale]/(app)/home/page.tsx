import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { ShowMore } from "@/components/show-more";
import { BrandGrid } from "@/features/brands/brand-card";
import { countFollowedBrands, getHomeFeed, getInterestIds, getSuggestedBrands } from "@/features/catalogue";
import { ProductGrid } from "@/features/products/product-grid";
import { readCount, readQuery, type RawQuery } from "@/lib/query";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("home") };
}

/** Products shown before the brand suggestions break up the feed. */
const opening = 9;

/** The moment this feed was first opened. Later pages reuse it, so the order holds still. */
function feedTime(value: string | undefined): string {
  const now = Date.now();
  const asked = value ? Date.parse(value) : NaN;
  return new Date(asked <= now && asked > now - 86_400_000 ? asked : now).toISOString();
}

export default async function HomePage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const count = readCount(raw);
  const at = feedTime(readQuery(raw, ["at"]).at);
  const [viewer, locale, t] = await Promise.all([requireViewer(), getLocale(), getTranslations("home")]);
  const [feed, suggestions, interestIds, followed] = await Promise.all([
    getHomeFeed(locale, at, count),
    getSuggestedBrands(locale),
    getInterestIds(),
    countFollowedBrands(),
  ]);
  const personal = followed > 0 || interestIds.length > 0;

  return (
    <div className="page">
      <PageHeader
        title={viewer.displayName ? t("greeting", { name: `\u2068${viewer.displayName}\u2069` }) : t("greetingNoName")}
        intro={feed.items.length ? t(personal ? "introPersonal" : "introNew") : undefined}
      >
        {feed.items.length > 0 && (
          <ButtonLink href="/settings/interests" variant="quiet">{t(interestIds.length ? "editInterests" : "pickInterests")}</ButtonLink>
        )}
      </PageHeader>
      {feed.items.length ? (
        <ProductGrid products={feed.items.slice(0, opening)} lead first />
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
          <ButtonLink href="/settings/interests">{t(interestIds.length ? "editInterests" : "pickInterests")}</ButtonLink>
        </EmptyState>
      )}
      {suggestions.length > 0 && (
        <section className="my-16 border-y border-line py-10">
          <SectionHeading title={t(personal ? "suggestions" : "suggestionsNew")} href="/discover/brands" action={t("allBrands")} />
          <BrandGrid brands={suggestions} />
        </section>
      )}
      {feed.items.length > opening && (
        <>
          {suggestions.length === 0 && <div className="h-10" />}
          <h2 className="sr-only">{t("more")}</h2>
          <ProductGrid products={feed.items.slice(opening)} />
        </>
      )}
      <ShowMore query={{ at }} shown={count} hasMore={feed.hasMore} />
    </div>
  );
}
