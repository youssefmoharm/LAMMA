"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Star } from "@/components/star";
import { saveProduct, unsaveProduct } from "@/features/library/actions";
import { useLibrary } from "@/features/library/library-provider";
import { useMark } from "@/features/library/use-mark";
import { saveFromStore } from "./actions";

type Props = { brandId: string; storeId: string; title: string; savedId: string | null };

/** Saves something LAMMA has no record of yet: the first save makes one. */
export function StoreSaveButton({ brandId, storeId, title, savedId }: Props) {
  const t = useTranslations();
  const { notify, pickCollections, invite } = useLibrary();
  const { on, pending, set } = useMark(storeId, savedId !== null);
  const [known, setKnown] = useState(savedId);

  /** LAMMA's record outlives the save, so this does not ask the store again. */
  async function restore(id: string, collectionIds: string[]) {
    const stored = await set(true, () => saveProduct(id, collectionIds), Boolean);
    notify(t(stored ? "library.restored" : "library.failed"));
  }

  async function toggle() {
    if (invite) return invite();
    if (pending) return;
    if (on && known) {
      const collections = await set(false, () => unsaveProduct(known), (result) => result !== null);
      if (!collections) return notify(t("library.failed"));
      return notify(t("library.unsaved", { count: collections.length }), { label: t("library.undo"), run: () => void restore(known, collections) });
    }
    let limited = false;
    const saved = await set(true, async () => {
      const result = await saveFromStore(brandId, storeId);
      if ("id" in result) return result.id;
      limited = result.error === "limit";
      return null;
    }, (id) => id !== null);
    if (!saved) return notify(t(limited ? "stores.saveLimit" : "library.failed"));
    setKnown(saved);
    notify(t("library.saved"), { label: t("collections.add"), run: () => pickCollections({ id: saved, title }) });
  }

  return (
    <button
      type="button"
      aria-haspopup={invite ? "dialog" : undefined}
      aria-pressed={on}
      aria-busy={pending}
      aria-label={t("library.saveLabel", { product: title })}
      onClick={toggle}
      className={`grid size-11 place-items-center rounded-md transition-colors ${on ? "bg-brand text-accent" : "bg-background text-brand hover:bg-surface-muted"}`}
    >
      <Star lit={on} className="size-5" />
    </button>
  );
}
