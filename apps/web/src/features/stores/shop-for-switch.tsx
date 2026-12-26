"use client";

import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { setShopFor } from "./actions";
import type { ShopFor } from "./data";

const options: ShopFor[] = ["men", "women", "all"];

/** Whose clothes to show. Remembered for the next visit. */
export function ShopForSwitch({ value }: { value: ShopFor }) {
  const t = useTranslations("stores");
  const [shown, setShown] = useOptimistic(value);
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t("shopFor")} aria-busy={pending} className="inline-flex rounded-md border border-control">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={shown === option}
          onClick={() => start(async () => {
            setShown(option);
            await setShopFor(option);
          })}
          className={`min-h-11 px-4 text-[0.9375rem] font-semibold transition-colors first:rounded-s-[5px] last:rounded-e-[5px] ${
            shown === option ? "bg-brand text-on-brand" : "hover:bg-surface-muted"
          }`}
        >
          {t(option)}
        </button>
      ))}
    </div>
  );
}
