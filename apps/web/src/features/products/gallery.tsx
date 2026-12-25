"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ProductImage } from "./product-image";

export function Gallery({ photos, title }: { photos: string[]; title: string }) {
  const t = useTranslations("products");
  const [shown, setShown] = useState(0);
  return (
    <div>
      <div className="aspect-4/5 overflow-hidden rounded-sm bg-surface-muted">
        <ProductImage key={photos[shown]} photo={photos[shown] ?? null} sizes="(min-width: 64rem) 55vw, (min-width: 48rem) 50vw, 100vw" alt={title} eager />
      </div>
      {photos.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-3">
          {photos.map((photo, index) => (
            <li key={photo}>
              <button
                type="button"
                aria-label={t("photo", { number: String(index + 1), total: String(photos.length) })}
                aria-pressed={index === shown}
                onClick={() => setShown(index)}
                className={`block aspect-4/5 w-full overflow-hidden rounded-sm outline-brand ${index === shown ? "outline-2 outline-offset-2" : ""}`}
              >
                <ProductImage photo={photo} sizes="8rem" compact />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
