"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonStyles } from "@/components/button";
import { useLibrary } from "@/features/library/library-provider";
import { sendLink } from "./send-link";

type Props = {
  /** A page of LAMMA's, language included, or a store's own address. */
  link: string;
  title: string;
  className?: string;
  onDark?: boolean;
};

export function ShareButton({ link, title, className, onDark = false }: Props) {
  const t = useTranslations("share");
  const { notify } = useLibrary();

  async function share() {
    const result = await sendLink(link, title);
    if (result !== "sent") notify(t(result));
  }

  return (
    <button type="button" onClick={share} aria-label={t("label", { name: title })} className={buttonStyles(onDark ? "outlineOnDark" : "secondary", className)}>
      <Share2 className="size-4" aria-hidden="true" />
      {t("share")}
    </button>
  );
}
