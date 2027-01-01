import { useTranslations } from "next-intl";

/** Close to both the list of boards and one board. */
export default function CollectionsLoading() {
  const t = useTranslations("common");
  return (
    <div role="status" className="page animate-pulse pt-10 sm:pt-16">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-12 w-56 rounded-sm bg-surface-muted sm:h-16 sm:w-80" />
      <div className="mt-12 grid gap-x-6 gap-y-12 md:grid-cols-2 lg:gap-x-10">
        {[0, 1].map((board) => <div key={board} className="aspect-8/5 rounded-sm bg-surface-muted" />)}
      </div>
    </div>
  );
}
