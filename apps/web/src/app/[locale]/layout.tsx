import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { IBM_Plex_Sans_Arabic, Manrope, Sora } from "next/font/google";
import type { ReactNode } from "react";
import { VisitCounter } from "@/features/visits/visit-counter";
import { routing } from "@/i18n/routing";
import { fixLocale } from "@/i18n/static-locale";
import { env } from "@/lib/env";
import "../globals.css";

const sora = Sora({ subsets: ["latin"], variable: "--font-sora", weight: ["600"] });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });
const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  variable: "--font-plex-arabic",
  weight: ["400", "500", "600"],
});

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "meta" });
  const brand = locale === "ar" ? "لَمّة" : "LAMMA";
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: t("title"), template: `%s | ${brand}` },
    description: t("description"),
    applicationName: "LAMMA",
    openGraph: { siteName: "LAMMA", locale: locale === "ar" ? "ar_EG" : "en_US", type: "website" },
  };
}

export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));

export const viewport: Viewport = { themeColor: "#F7F5EF", viewportFit: "cover" };

export default async function LocaleLayout({ children, params }: Props) {
  const locale = await fixLocale(params);
  // Staff text is sent to staff pages only, and emails are written on the server.
  const messages: Partial<Awaited<ReturnType<typeof getMessages>>> = { ...(await getMessages()) };
  delete messages.admin;
  delete messages.emails;
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${sora.variable} ${manrope.variable} ${plexArabic.variable}`}
    >
      <body>
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
        {env.isLive && <VisitCounter />}
      </body>
    </html>
  );
}
