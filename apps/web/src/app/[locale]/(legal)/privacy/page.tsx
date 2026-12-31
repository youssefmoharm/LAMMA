import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal-page";
import { fixLocale } from "@/i18n/static-locale";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  await fixLocale(params);
  const t = await getTranslations("legal.privacy");
  return { title: t("title"), alternates: { languages: { ar: "/ar/privacy", en: "/en/privacy", "x-default": "/ar/privacy" } } };
}

/** Change the date whenever what the text says changes. */
export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  return <LegalPage page="privacy" locale={await fixLocale(params)} updated={new Date("2026-12-31T12:00:00Z")} />;
}
