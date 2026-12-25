import { symbol, wordmark, wordmarkArabic } from "@lamma/core/brand";
import { useLocale } from "next-intl";

type Props = { className?: string };

/** Decorative by default: give the surrounding link or heading its own name. */
export function BrandSymbol({ className, tone = "light" }: Props & { tone?: "light" | "dark" }) {
  return (
    <svg viewBox={symbol.viewBox} className={className} aria-hidden="true" focusable="false">
      <path d={symbol.frame + symbol.sweep} fill={tone === "light" ? "var(--forest)" : "var(--ivory)"} />
      <path d={symbol.star} fill="var(--lime)" />
    </svg>
  );
}

/** Symbol with the wordmark of the current language. */
export function BrandLockup({ tone = "light" }: { tone?: "light" | "dark" }) {
  const arabic = useLocale() === "ar";
  const word = arabic ? wordmarkArabic : wordmark;
  return (
    <span className="flex items-center gap-2.5">
      <BrandSymbol tone={tone} className="h-7 w-auto" />
      <svg
        viewBox={word.viewBox}
        className={arabic ? "h-7 w-auto -translate-y-0.5" : "h-3.5 w-auto"}
        aria-hidden="true"
        focusable="false"
      >
        <path d={word.path} fill={tone === "light" ? "var(--forest)" : "var(--ivory)"} />
      </svg>
    </span>
  );
}
