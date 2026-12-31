import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { getCollections } from "@/features/catalogue";
import { CollectionCard } from "@/features/library/collection-card";
import { NewCollectionButton } from "@/features/library/collection-controls";
import { LibraryTabs } from "@/features/shell/nav-links";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("collections");
  return { title: t("title") };
}

export default async function CollectionsPage() {
  const [t, collections] = await Promise.all([getTranslations("collections"), getCollections()]);
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={collections.length ? t("private") : undefined}>
        {collections.length > 0 && <NewCollectionButton />}
      </PageHeader>
      <LibraryTabs />
      {collections.length ? (
        <ul className="grid gap-x-6 gap-y-12 md:grid-cols-2 lg:gap-x-10 lg:gap-y-16">
          {collections.map((collection) => <li key={collection.id} className="min-w-0"><CollectionCard collection={collection} /></li>)}
        </ul>
      ) : (
        <EmptyState title={t("emptyTitle")} text={t("emptyText")}><NewCollectionButton /></EmptyState>
      )}
    </div>
  );
}
