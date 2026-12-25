"use client";

import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

type Shape = "loading" | "tall" | "wide" | "failed";

/**
 * A merchant's own photo inside a frame of fixed shape. Tall photos fill the
 * frame; square and wide ones are shown whole, so a shoe never loses its toe.
 * Photos load straight from the merchant, which is why there is no resizing yet.
 */
export function ProductImage({ url, alt = "", eager = false, compact = false, dimmed = false }: { url: string | null; alt?: string; eager?: boolean; compact?: boolean; dimmed?: boolean }) {
  const t = useTranslations("products");
  const [shape, setShape] = useState<Shape>("loading");
  const settle = (image: HTMLImageElement) =>
    setShape(image.naturalWidth === 0 ? "failed" : image.naturalWidth / image.naturalHeight > 0.92 ? "wide" : "tall");

  if (!url || shape === "failed") {
    return (
      <span className="grid size-full place-content-center justify-items-center gap-2 bg-surface-muted p-2 text-center text-sm text-text-muted">
        <ImageOff className="size-6" strokeWidth={1.5} aria-hidden="true" />
        <span className={compact ? "sr-only" : ""}>{t("noPhoto")}</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- see above
    <img
      // An image can finish, or fail, before this component wakes up.
      ref={(image) => {
        if (image?.complete && shape === "loading") settle(image);
      }}
      src={url}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={(event) => settle(event.currentTarget)}
      onError={() => setShape("failed")}
      className={`size-full bg-surface-muted ${shape === "wide" ? "object-contain" : "object-cover"} ${dimmed ? "opacity-60" : ""}`}
    />
  );
}
