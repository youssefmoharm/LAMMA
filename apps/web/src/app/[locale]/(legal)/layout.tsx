import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LegalLinks } from "@/features/legal/legal-links";
import { LocaleSwitch } from "@/components/locale-switch";
import { BrandLockup } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { fixLocale } from "@/i18n/static-locale";

export default async function LegalLayout({ children, params }: LayoutProps<"/[locale]">) {
  await fixLocale(params);
  const t = await getTranslations("common");
  return (
    <>
      <header className="border-b border-line">
        <div className="page flex h-16 items-center justify-between">
          <Link href="/" aria-label={t("home")} className="flex min-h-11 items-center"><BrandLockup /></Link>
          <Suspense><LocaleSwitch /></Suspense>
        </div>
      </header>
      <main className="pb-16">{children}</main>
      <footer className="page border-t border-line py-6"><LegalLinks /></footer>
    </>
  );
}
