import { symbol } from "@lamma/core/brand";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LegalLinks } from "@/features/legal/legal-links";
import { LocaleSwitch } from "@/components/locale-switch";
import { BrandLockup } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { fixLocale } from "@/i18n/static-locale";

export default async function AuthLayout({ children, params }: LayoutProps<"/[locale]">) {
  await fixLocale(params);
  const t = await getTranslations("common");
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-5 pb-10 sm:px-10">
        <header className="flex items-center justify-between py-4">
          <Link href="/" aria-label={t("home")} className="flex min-h-11 items-center"><BrandLockup /></Link>
          <Suspense><LocaleSwitch /></Suspense>
        </header>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</main>
        <footer className="flex justify-center"><LegalLinks /></footer>
      </div>
      <div aria-hidden="true" className="relative hidden overflow-hidden bg-brand lg:block">
        <svg viewBox={symbol.viewBox} className="absolute -bottom-[8%] -right-[12%] h-[82%] w-auto max-w-none">
          <path d={symbol.frame + symbol.sweep} fill="var(--color-brand-hover)" />
          <path d={symbol.star} fill="var(--lime)" />
        </svg>
        <p className="display absolute start-12 top-12 max-w-[9ch] text-title text-on-brand">{t("tagline")}</p>
      </div>
    </div>
  );
}
