import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ShowMore } from "@/components/show-more";
import { getCollections, getSaved } from "@/features/catalogue";
import { AddFromSaved } from "@/features/library/add-from-saved";
import { CollectionControls, UnfileButton } from "@/features/library/collection-controls";
import { MoodBoard } from "@/features/library/mood-board";
import { getCollectionSharing } from "@/features/sharing/data";
import { ShareCollectionButton } from "@/features/sharing/share-collection";
import { readCount, type RawQuery } from "@/lib/query";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<RawQuery> };

const loadCollection = cache(async (id: string) =>
  z.uuid().safeParse(id).success ? (await getCollections(id))[0] : undefined,
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const collection = await loadCollection((await params).id);
  return { title: collection?.name };
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const [{ id }, raw, locale, t] = await Promise.all([params, searchParams, getLocale(), getTranslations("collections")]);
  const collection = await loadCollection(id);
  if (!collection) notFound();
  const count = readCount(raw);
  const [products, sharing] = await Promise.all([getSaved(locale, { p_collection: id }, count), getCollectionSharing(id)]);
  const size = t("count", { count: collection.count });
  return (
    <div className="page">
      <PageHeader title={collection.name} intro={sharing?.key ? t("countShared", { count: size }) : size}>
        <div className="flex flex-wrap gap-3">
          {collection.count > 0 && <AddFromSaved collectionId={id} />}
          {sharing && <ShareCollectionButton collection={{ id, name: collection.name }} sharing={sharing} />}
          <CollectionControls id={id} name={collection.name} />
        </div>
      </PageHeader>
      {products.items.length ? (
        <MoodBoard products={products.items} action={(product) => <UnfileButton collectionId={id} product={{ id: product.id, title: product.title }} />} />
      ) : (
        <EmptyState title={t("emptyCollectionTitle")} text={t("emptyCollectionText")}>
          <AddFromSaved collectionId={id} />
          <ButtonLink href="/discover" variant="secondary">{t("fromDiscover")}</ButtonLink>
        </EmptyState>
      )}
      <ShowMore query={{}} shown={count} hasMore={products.hasMore} />
    </div>
  );
}
