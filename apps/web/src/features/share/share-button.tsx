"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonStyles } from "@/components/button";
import { useLibrary } from "@/features/library/library-provider";

type Props = {
  /** A page of LAMMA's, language included, or a store's own address. */
  link: string;
  title: string;
  className?: string;
  onDark?: boolean;
};

/** Opens the device's own share sheet, or copies the link where there is none. */
export function ShareButton({ link, title, className, onDark = false }: Props) {
  const t = useTranslations("share");
  const { notify } = useLibrary();

  async function share() {
    const url = new URL(link, window.location.origin).toString();
    if (navigator.share) {
      try {
        return await navigator.share({ title, url });
      } catch (error) {
        // Closing the sheet is a choice, not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    const copied = await navigator.clipboard.writeText(url).then(() => true, () => false);
    notify(t(copied ? "copied" : "failed"));
  }

  return (
    <button type="button" onClick={share} aria-label={t("label", { name: title })} className={buttonStyles(onDark ? "outlineOnDark" : "secondary", className)}>
      <Share2 className="size-4" aria-hidden="true" />
      {t("share")}
    </button>
  );
}
