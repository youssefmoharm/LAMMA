"use client";

import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { photoWidths } from "@/lib/photo-widths";

type Props = {
  photo: string | null;
  /** How wide it is shown, as in the img attribute. */
  sizes?: string;
  alt?: string;
  eager?: boolean;
  compact?: boolean;
  dimmed?: boolean;
};
const at = (photo: string, width: number): string => {
  if (!photo.startsWith("https://")) return `/photo/${photo}?w=${width}`;
  const url = new URL(photo);
  url.searchParams.set("width", String(width));
  return url.toString();
};
type Shape = "loading" | "tall" | "wide" | "failed";

/**
 * A merchant's own photo inside a frame of fixed shape. Tall photos fill the
 * frame; square and wide ones are shown whole, so a shoe never loses its toe.
 * `photo` is a key for LAMMA's /photo address, which fetches, checks and resizes
 * it, or the https address of a store's own photo server, which resizes too.
 */
export function ProductImage({ photo, sizes = "(min-width: 64rem) 25vw, 50vw", alt = "", eager = false, compact = false, dimmed = false }: Props) {
  const t = useTranslations("products");
  const [shape, setShape] = useState<Shape>("loading");
  const settle = (image: HTMLImageElement) =>
    setShape(image.naturalWidth === 0 ? "failed" : image.naturalWidth / image.naturalHeight > 0.92 ? "wide" : "tall");

  if (!photo || shape === "failed") {
    return (
      <span className="grid size-full place-content-center justify-items-center gap-2 bg-surface-muted p-2 text-center text-sm text-text-muted">
        <ImageOff className="size-6" strokeWidth={1.5} aria-hidden="true" />
        <span className={compact ? "sr-only" : ""}>{t("noPhoto")}</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image would resize it a second time
    <img
      // An image can finish, or fail, before this component wakes up.
      ref={(image) => {
        if (image?.complete && shape === "loading") settle(image);
      }}
      sizes={sizes}
      srcSet={photoWidths.map((width) => `${at(photo, width)} ${width}w`).join(", ")}
      src={at(photo, 800)}
      referrerPolicy="no-referrer"
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      onLoad={(event) => settle(event.currentTarget)}
      onError={() => setShape("failed")}
      className={`size-full bg-surface-muted ${shape === "wide" ? "object-contain" : "object-cover"} ${dimmed ? "opacity-60" : ""}`}
    />
  );
}
