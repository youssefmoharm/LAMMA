import type { Locale } from "@lamma/core/locales";
import type { Metadata } from "next";

type Page = {
  locale: Locale;
  /** After the language, starting with a slash. Empty for the welcome page. */
  path: string;
  title: string;
  description: string;
  /** Left out, the picture is LAMMA's own. */
  image?: { url: string; alt: string };
};

const ogLocale: Record<Locale, string> = { ar: "ar_EG", en: "en_US" };
const size = { width: 1200, height: 630 };

/** What search engines and shared links show for a page that anybody may open. */
export function describePublicPage({ locale, path, title, description, image }: Page): Metadata {
  const other: Locale = locale === "ar" ? "en" : "ar";
  const url = `/${locale}${path}`;
  const images = [{ ...size, ...(image ?? { url: "/opengraph-image.png", alt: "LAMMA" }) }];
  return {
    description,
    alternates: { canonical: url, languages: { ar: `/ar${path}`, en: `/en${path}`, "x-default": `/ar${path}` } },
    openGraph: { siteName: "LAMMA", type: "website", locale: ogLocale[locale], alternateLocale: ogLocale[other], url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

/** One line of plain text, cut between words. */
export function summarize(text: string, max = 160): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  // Text with hardly any spaces is cut wherever it has to be.
  return `${space > max / 2 ? cut.slice(0, space) : cut}…`;
}
