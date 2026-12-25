import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { LibraryTabs } from "@/features/shell/nav-links";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("collections");
  return { title: t("title") };
}

// Phase 1 shell. The list itself arrives in Phase 2, with products to keep.
export default function CollectionsPage() {
  const t = useTranslations("collections");
  return (
    <div className="page">
      <PageHeader title={t("title")} />
      <LibraryTabs />
      <EmptyState title={t("emptyTitle")} text={t("emptyText")} />
    </div>
  );
}
