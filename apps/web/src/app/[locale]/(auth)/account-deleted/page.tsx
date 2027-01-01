import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { fixLocale } from "@/i18n/static-locale";

export async function generateMetadata({ params }: PageProps<"/[locale]/account-deleted">): Promise<Metadata> {
  await fixLocale(params);
  const t = await getTranslations("deletion");
  return { title: t("doneTitle"), robots: { index: false } };
}

export default async function AccountDeletedPage({ params }: PageProps<"/[locale]/account-deleted">) {
  await fixLocale(params);
  const t = await getTranslations("deletion");
  return (
    <div role="status">
      <h1 className="display text-title">{t("doneTitle")}</h1>
      <p className="mt-3">{t("doneText")}</p>
      <div className="mt-8"><ButtonLink href="/" variant="secondary">{t("doneHome")}</ButtonLink></div>
    </div>
  );
}
