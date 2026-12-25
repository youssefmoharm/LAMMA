import { useTranslations } from "next-intl";

export default function ProductSkeleton() {
  const t = useTranslations("common");
  return (
    <div role="status" className="page grid animate-pulse gap-8 pt-6 sm:pt-10 md:grid-cols-2 lg:grid-cols-[7fr_5fr] lg:gap-16">
      <span className="sr-only">{t("loading")}</span>
      <div className="aspect-4/5 rounded-sm bg-surface-muted" />
      <div className="space-y-4 pt-3">
        <div className="h-5 w-28 rounded-sm bg-surface-muted" />
        <div className="h-10 w-4/5 rounded-sm bg-surface-muted" />
        <div className="h-7 w-36 rounded-sm bg-surface-muted" />
        <div className="h-32 rounded-sm bg-surface-muted" />
        <div className="h-13 rounded-md bg-surface-muted" />
      </div>
    </div>
  );
}
