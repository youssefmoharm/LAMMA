import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing } from "./routing";

/** Lets a public page be rendered ahead of time instead of on every visit. */
export async function fixLocale(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (hasLocale(routing.locales, locale)) setRequestLocale(locale);
}
