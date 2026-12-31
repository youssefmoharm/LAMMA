"use client";

import { useTranslations } from "next-intl";
import { Star } from "@/components/star";
import { saveProduct, unsaveProduct } from "@/features/library/actions";
import { useLibrary } from "@/features/library/library-provider";
import { useMark } from "@/features/library/use-mark";

type Props = { product: { id: string; title: string; isSaved: boolean }; labelled?: boolean };

export function SaveButton({ product, labelled = false }: Props) {
  const t = useTranslations();
  const { mark, notify, pickCollections, refreshLists, invite } = useLibrary();
  const { on, pending, set } = useMark(product.id, product.isSaved);

  async function restore(collectionIds: string[]) {
    const stored = await saveProduct(product.id, collectionIds).catch(() => false);
    if (!stored) return notify(t("library.failed"));
    mark(product.id, true);
    notify(t("library.restored"));
    refreshLists();
  }

  async function toggle() {
    if (invite) return invite();
    if (pending) return;
    if (on) {
      const collections = await set(false, () => unsaveProduct(product.id), (result) => result !== null);
      if (!collections) return notify(t("library.failed"));
      notify(t("library.unsaved", { count: collections.length }), { label: t("library.undo"), run: () => void restore(collections) });
    } else {
      const stored = await set(true, () => saveProduct(product.id), Boolean);
      if (!stored) return notify(t("library.failed"));
      notify(t("library.saved"), { label: t("collections.add"), run: () => pickCollections(product) });
    }
    refreshLists();
  }

  return (
    <button
      type="button"
      aria-haspopup={invite ? "dialog" : undefined}
      aria-pressed={on}
      aria-label={t("library.saveLabel", { product: product.title })}
      onClick={toggle}
      className={
        labelled
          ? `inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md border px-5 font-semibold transition-colors ${
              on ? "border-brand bg-brand text-on-brand" : "border-control hover:border-brand hover:bg-surface-muted"
            }`
          : `grid size-11 place-items-center rounded-md transition-colors ${
              on ? "bg-brand text-accent" : "bg-background text-brand hover:bg-surface-muted"
            }`
      }
    >
      <span className={labelled && on ? "text-accent" : ""}><Star lit={on} className={labelled ? "size-4" : "size-5"} /></span>
      {labelled && t(on ? "library.isSaved" : "library.save")}
    </button>
  );
}
