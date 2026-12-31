import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal-page";
import { fixLocale } from "@/i18n/static-locale";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  await fixLocale(params);
  const t = await getTranslations("legal.terms");
  return { title: t("title"), alternates: { languages: { ar: "/ar/terms", en: "/en/terms", "x-default": "/ar/terms" } } };
}

/** Change the date whenever what the text says changes. */
export default async function TermsPage({ params }: PageProps<"/[locale]/terms">) {
  return <LegalPage page="terms" locale={await fixLocale(params)} updated={new Date("2026-12-31T12:00:00Z")} />;
}
