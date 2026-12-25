import { useTranslations } from "next-intl";

/** Matches the page header and list rhythm so nothing jumps when data lands. */
export function PageSkeleton() {
  const t = useTranslations("common");
  return (
    <div role="status" className="page animate-pulse pt-10 sm:pt-16">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-12 w-56 rounded-sm bg-surface-muted sm:h-16 sm:w-80" />
      <div className="mt-4 h-5 w-40 rounded-sm bg-surface-muted" />
      <div className="mt-12 divide-y divide-line border-y border-line">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-4 py-5">
            <div className="size-14 rounded-sm bg-surface-muted" />
            <div className="h-5 w-40 rounded-sm bg-surface-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
