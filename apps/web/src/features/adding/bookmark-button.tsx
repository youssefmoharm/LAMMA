"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonStyles } from "@/components/button";

/** Hands the address of the page it is pressed on to LAMMA, and nothing else about that page. */
const script = (origin: string) => `javascript:location.href=${JSON.stringify(`${origin}/add?url=`)}+encodeURIComponent(location.href)`;

/** A bookmark to drag to the browser's bar. Phones have the share sheet instead. */
export function BookmarkButton() {
  const t = useTranslations("add");
  return (
    <div className="mt-4 hidden lg:pointer-fine:block">
      <p className="text-text-muted">{t("bookmark")}</p>
      <a
        // React refuses to write script addresses, and this one is only for dragging.
        ref={(link) => link?.setAttribute("href", script(window.location.origin))}
        onClick={(event) => event.preventDefault()}
        className={buttonStyles("secondary", "mt-3 min-h-12 cursor-grab")}
      >
        <Plus className="size-4" aria-hidden="true" />
        {t("bookmarkName")}
      </a>
    </div>
  );
}
