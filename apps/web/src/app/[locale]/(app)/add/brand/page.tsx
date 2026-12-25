import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { PageHeader } from "@/components/page-header";
import { LinkForm } from "@/features/adding/link-form";

export const maxDuration = 30;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("add");
  return { title: t("brandTitle") };
}

export default async function AddBrandPage() {
  const t = await getTranslations("add");
  return (
    <div className="page">
      <PageHeader title={t("brandTitle")} intro={t("brandIntro")}>
        <ButtonLink href="/discover/brands" variant="quiet">{t("searchBrands")}</ButtonLink>
      </PageHeader>
      <div className="max-w-2xl"><LinkForm kind="brand" /></div>
    </div>
  );
}
