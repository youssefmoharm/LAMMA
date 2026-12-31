import type { Locale } from "@lamma/core/locales";

// Prices in Egyptian shops, online and off, use 0-9 in both languages.
const tags: Record<Locale, string> = { ar: "ar-EG-u-nu-latn", en: "en-EG" };

export function formatPrice(amount: number, currency: string, locale: Locale): string {
  return new Intl.NumberFormat(tags[locale], {
    style: "currency",
    currency,
    trailingZeroDisplay: "stripIfInteger",
  }).format(amount);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(tags[locale]).format(value);
}

export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(tags[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Cairo",
  }).format(date);
}

/** A share between 0 and 1, rounded down so that it never promises more than there is. */
export function formatPercent(share: number, locale: Locale): string {
  return new Intl.NumberFormat(tags[locale], { style: "percent", maximumFractionDigits: 0 }).format(Math.floor(share * 100 + 1e-9) / 100);
}
