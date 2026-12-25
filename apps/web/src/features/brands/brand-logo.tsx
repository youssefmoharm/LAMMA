"use client";

import { useState } from "react";

/** The brand's own logo, or its initial. Never an invented mark. */
export function BrandLogo({ brand, className = "size-14 text-xl" }: { brand: { name: string; logoUrl: string | null }; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!brand.logoUrl || failed) {
    return (
      <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-sm bg-surface-muted font-display font-semibold text-brand ${className}`}>
        {[...brand.name][0]}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already small, and capped at 2 MB on upload
    <img
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) setFailed(true);
      }}
      src={brand.logoUrl}
      alt=""
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-sm border border-line bg-surface object-contain p-1 ${className}`}
    />
  );
}
