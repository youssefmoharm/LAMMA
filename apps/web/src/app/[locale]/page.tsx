import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { symbol } from "@lamma/core/brand";
import { ButtonLink } from "@/components/button";
import { LegalLinks } from "@/features/legal/legal-links";
import { LocaleSwitch } from "@/components/locale-switch";
import { BrandLockup } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { fixLocale } from "@/i18n/static-locale";
import { describePublicPage } from "@/lib/public-page";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = await fixLocale(params);
  const t = await getTranslations("meta");
  return describePublicPage({ locale, path: "", title: t("title"), description: t("description") });
}

const steps = ["follow", "save", "organize", "buy"] as const;

export default async function WelcomePage({ params }: PageProps<"/[locale]">) {
  await fixLocale(params);
  const t = await getTranslations("welcome");
  const tCommon = await getTranslations("common");
  return (
    <>
      <div className="on-dark relative flex min-h-svh flex-col overflow-hidden bg-brand text-on-brand">
        {/* The mark, cropped as architecture. It is never mirrored, so each
            direction gets its own offset to keep the star whole and clear of the text. */}
        <svg
          viewBox={symbol.viewBox}
          aria-hidden="true"
          className="absolute -bottom-[12%] -end-[14%] w-[150%] max-w-none sm:-end-[5%] sm:w-[105%] lg:-bottom-[26%] lg:-end-[6%] lg:w-[82%] rtl:-end-[34%] sm:rtl:-end-[22%] lg:rtl:-end-[32%]"
        >
          <path d={symbol.frame + symbol.sweep} fill="var(--color-brand-hover)" />
          <path d={symbol.star} fill="var(--lime)" />
        </svg>

        <header className="page relative flex items-center justify-between py-4">
          <Link href="/" aria-label={tCommon("home")} className="flex min-h-11 items-center"><BrandLockup tone="dark" /></Link>
          <div className="flex items-center gap-1 sm:gap-3">
            <Suspense><LocaleSwitch /></Suspense>
            <Link href="/sign-in" className="inline-flex min-h-11 items-center px-2 text-[0.9375rem] font-semibold hover:underline hover:underline-offset-4">
              {t("signIn")}
            </Link>
          </div>
        </header>

        <main className="page relative flex flex-1 flex-col justify-start pt-[9vh] pb-16 lg:justify-center lg:pt-0">
          <h1 className="display max-w-[15ch] text-display rtl:max-w-[18ch]">{t("headline")}</h1>
          <p className="mt-6 max-w-md text-lg">{t("intro")}</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <ButtonLink href="/sign-up" variant="onDark">{t("create")}</ButtonLink>
            <Link href="/discover" className="inline-flex min-h-11 items-center font-semibold underline decoration-2 underline-offset-[6px]">{t("browse")}</Link>
          </div>
        </main>
      </div>

      <section aria-labelledby="how" className="page py-20 sm:py-28">
        <h2 id="how" className="text-section font-semibold">{t("how")}</h2>
        <dl className="mt-8 border-t border-line">
          {steps.map((step) => (
            <div key={step} className="grid gap-2 border-b border-line py-7 sm:grid-cols-[1fr_1fr] sm:items-baseline sm:gap-10 sm:py-10">
              <dt className="display text-title">{t(step)}</dt>
              <dd className="max-w-md text-text-muted">{t(`${step}Text`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="page flex flex-wrap items-center justify-between gap-4 border-t border-line py-8">
        <BrandLockup />
        <LegalLinks />
        <p className="text-text-muted">{tCommon("tagline")}</p>
      </footer>
    </>
  );
}
