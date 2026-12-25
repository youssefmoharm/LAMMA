"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ProductImage } from "./product-image";

export function Gallery({ images, title }: { images: string[]; title: string }) {
  const t = useTranslations("products");
  const [shown, setShown] = useState(0);
  return (
    <div>
      <div className="aspect-4/5 overflow-hidden rounded-sm bg-surface-muted">
        <ProductImage key={images[shown]} url={images[shown] ?? null} alt={title} eager />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-3">
          {images.map((url, index) => (
            <li key={url}>
              <button
                type="button"
                aria-label={t("photo", { number: String(index + 1), total: String(images.length) })}
                aria-pressed={index === shown}
                onClick={() => setShown(index)}
                className={`block aspect-4/5 w-full overflow-hidden rounded-sm outline-brand ${index === shown ? "outline-2 outline-offset-2" : ""}`}
              >
                <ProductImage url={url} compact />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
