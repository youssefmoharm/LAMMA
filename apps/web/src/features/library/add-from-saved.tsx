"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Notice } from "@/components/notice";
import { Star } from "@/components/star";
import { ProductImage } from "@/features/products/product-image";
import { getSavedChoices, setInCollection, type SavedChoices } from "./actions";
import { useLibrary } from "./library-provider";

/** Fills a collection from what is already saved, without opening each product. */
export function AddFromSaved({ collectionId, variant }: { collectionId: string; variant?: "secondary" }) {
  const t = useTranslations("collections");
  const { refreshLists } = useLibrary();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} aria-haspopup="dialog" onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden="true" />{t("fromSaved")}</Button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          refreshLists();
        }}
        title={t("fromSaved")}
      >
        <Chooser collectionId={collectionId} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function Chooser({ collectionId, onDone }: { collectionId: string; onDone: () => void }) {
  const t = useTranslations();
  const [saved, setSaved] = useState<SavedChoices | "loading" | "failed">("loading");
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    getSavedChoices(collectionId)
      .catch(() => null)
      .then((result) => current && setSaved(result ?? "failed"));
    return () => {
      current = false;
    };
  }, [collectionId]);

  const show = (id: string, included: boolean) =>
    setSaved((now) => (typeof now === "string" ? now : { ...now, items: now.items.map((item) => (item.id === id ? { ...item, included } : item)) }));

  async function toggle(id: string, include: boolean) {
    if (busy.has(id)) return;
    setBusy((now) => new Set(now).add(id));
    setFailed(false);
    show(id, include);
    const stored = await setInCollection(collectionId, id, include).catch(() => false);
    if (!stored) {
      show(id, !include);
      setFailed(true);
    }
    setBusy((now) => new Set([...now].filter((item) => item !== id)));
  }

  if (saved === "loading") return <p role="status" className="text-text-muted">{t("common.loading")}</p>;
  if (saved === "failed") return <Notice tone="danger">{t("errors.generic")}</Notice>;
  if (saved.items.length === 0) {
    return (
      <>
        <p className="text-text-muted">{t("saved.emptyText")}</p>
        <ButtonLink href="/discover" className="mt-5 w-full">{t("collections.fromDiscover")}</ButtonLink>
      </>
    );
  }
  return (
    <div className="space-y-5">
      <ul className="-mx-1 grid max-h-[52svh] grid-cols-3 gap-2 overflow-y-auto p-1">
        {saved.items.map((item) => (
          <li key={item.id} className="min-w-0">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.included}
              aria-busy={busy.has(item.id)}
              aria-label={item.title}
              onClick={() => toggle(item.id, !item.included)}
              className="block w-full text-start"
            >
              <span className={`relative block aspect-4/5 overflow-hidden rounded-sm ${item.included ? "outline-2 -outline-offset-2 outline-brand" : ""}`}>
                <ProductImage photo={item.photo} sizes="9rem" compact />
                <span className={`absolute end-1.5 top-1.5 grid size-7 place-items-center rounded-sm ${item.included ? "bg-brand text-accent" : "bg-background text-brand"}`}>
                  <Star lit={item.included} className="size-4" />
                </span>
              </span>
              <span className="mt-1 block truncate text-sm"><bdi>{item.title}</bdi></span>
            </button>
          </li>
        ))}
      </ul>
      {saved.hasMore && <p className="text-sm text-text-muted">{t("collections.savedLatest", { count: String(saved.items.length) })}</p>}
      {failed && <Notice tone="danger">{t("errors.generic")}</Notice>}
      <Button className="w-full" onClick={onDone}>{t("common.done")}</Button>
    </div>
  );
}
