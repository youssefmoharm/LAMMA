import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("add");
  return { title: t("title") };
}

// Phase 1 shell. No link field until Phase 3 can actually process one.
export default function AddPage() {
  const t = useTranslations("add");
  return (
    <div className="page">
      <PageHeader title={t("title")} />
      <EmptyState title={t("emptyTitle")} text={t("emptyText")}>
        <ButtonLink href="/discover">{t("action")}</ButtonLink>
      </EmptyState>
    </div>
  );
}
