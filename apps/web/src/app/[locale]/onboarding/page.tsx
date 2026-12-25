import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LocaleSwitch } from "@/components/locale-switch";
import { BrandLockup } from "@/components/logo";
import { getCategories, listBrands } from "@/features/catalogue";
import { OnboardingForm } from "@/features/onboarding/onboarding-form";
import { redirect } from "@/i18n/navigation";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onboarding");
  return { title: t("interestsTitle") };
}

export default async function OnboardingPage() {
  const [viewer, locale] = await Promise.all([requireViewer(), getLocale()]);
  if (viewer.onboarded) redirect({ href: "/home", locale });
  const [interests, brands] = await Promise.all([getCategories(locale, true), listBrands(locale, {}, 12)]);
  return (
    <div className="page">
      <header className="flex items-center justify-between py-4">
        <BrandLockup />
        <Suspense><LocaleSwitch signedIn /></Suspense>
      </header>
      <main className="pt-8 sm:pt-14"><OnboardingForm interests={interests} brands={brands.items} /></main>
    </div>
  );
}
