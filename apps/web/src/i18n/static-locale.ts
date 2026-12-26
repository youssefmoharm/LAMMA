import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "./routing";

/**
 * Lets a public page be rendered ahead of time instead of on every visit.
 * `/robots.txt` and other names with a dot also arrive here as a language.
 * They still need a real one set, or looking for it ends in an error page.
 */
export async function fixLocale(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  const known = hasLocale(routing.locales, locale);
  setRequestLocale(known ? locale : routing.defaultLocale);
  if (!known) notFound();
  return locale;
}
