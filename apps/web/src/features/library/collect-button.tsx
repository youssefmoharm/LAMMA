"use client";

import { FolderPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonStyles } from "@/components/button";
import { useLibrary } from "./library-provider";

export function CollectButton({ product, quiet = false }: { product: { id: string; title: string }; quiet?: boolean }) {
  const t = useTranslations("collections");
  const { pickCollections, invite } = useLibrary();
  return (
    <button
      type="button"
      aria-label={t("addLabel", { product: product.title })}
      aria-haspopup="dialog"
      onClick={() => (invite ? invite() : pickCollections(product))}
      className={
        quiet
          ? "-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-start text-sm font-semibold text-brand hover:underline hover:underline-offset-4"
          : buttonStyles("secondary", "min-h-12 flex-1")
      }
    >
      <FolderPlus className="size-4 shrink-0" aria-hidden="true" />
      {t("add")}
    </button>
  );
}
