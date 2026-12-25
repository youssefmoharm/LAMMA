"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import { rememberLocale } from "@/features/settings/actions";

/** Stays on the same page. Written in the language it switches to. */
export function LocaleSwitch({ signedIn = false, className = "" }: { signedIn?: boolean; className?: string }) {
  const t = useTranslations("common");
  const other = useLocale() === "ar" ? "en" : "ar";
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());
  return (
    <Link
      href={{ pathname, query }}
      locale={other}
      lang={other}
      hrefLang={other}
      prefetch={false}
      onClick={() => signedIn && void rememberLocale(other)}
      className={`inline-flex min-h-11 items-center px-2 text-[0.9375rem] font-semibold hover:underline hover:underline-offset-4 ${className}`}
    >
      {t("switchLanguage")}
    </Link>
  );
}
