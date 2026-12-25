import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Star } from "@/components/star";
import { BrandInitial } from "@/features/brands/brand-list";
import { getFollowedBrands, getInterestIds, getInterestOptions } from "@/features/catalogue";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("home") };
}

function Choices({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line pb-2">
        <h2 className="text-section font-semibold">{title}</h2>
        {action}
      </div>
      <div className="pt-5">{children}</div>
    </section>
  );
}

export default async function HomePage() {
  const [viewer, locale, t] = await Promise.all([requireViewer(), getLocale(), getTranslations("home")]);
  const [options, interestIds, followed] = await Promise.all([
    getInterestOptions(locale),
    getInterestIds(),
    getFollowedBrands(locale, 6),
  ]);
  const interests = options.filter((option) => interestIds.includes(option.id));
  return (
    <div className="page">
      <PageHeader
        title={viewer.displayName ? t("greeting", { name: `\u2068${viewer.displayName}\u2069` }) : t("greetingNoName")}
        intro={t("intro")}
      />
      <EmptyState title={t("feedTitle")} text={t("feedText")} />
      <div className="mt-14 grid gap-14 lg:grid-cols-2">
        <Choices
          title={t("interests")}
          action={
            <ButtonLink href="/settings/interests" variant="quiet">
              {t(interests.length ? "editInterests" : "pickInterests")}
            </ButtonLink>
          }
        >
          {interests.length ? (
            <ul className="flex flex-wrap gap-x-6 gap-y-3">
              {interests.map((interest) => (
                <li key={interest.id} className="flex items-center gap-2 font-medium">
                  <Star className="size-3 text-brand" />
                  {interest.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-text-muted">{t("noInterests")}</p>
          )}
        </Choices>
        <Choices
          title={t("brands")}
          action={
            <ButtonLink href={followed.total ? "/brands" : "/discover"} variant="quiet">
              {t(followed.total ? "seeBrands" : "findBrands")}
            </ButtonLink>
          }
        >
          {followed.total ? (
            <ul className="grid gap-4 sm:grid-cols-2">
              {followed.brands.map((brand) => (
                <li key={brand.id} className="flex min-w-0 items-center gap-3 font-medium">
                  <BrandInitial name={brand.name} className="size-11 text-lg" />
                  <bdi className="truncate">{brand.name}</bdi>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-text-muted">{t("noBrands")}</p>
          )}
        </Choices>
      </div>
    </div>
  );
}
