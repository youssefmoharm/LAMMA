"use client";

import { useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { Star } from "@/components/star";
import { setFollowing } from "./actions";

export function FollowButton({ brandId, brandName, following }: { brandId: string; brandName: string; following: boolean }) {
  const t = useTranslations("brands");
  const [shown, setShown] = useOptimistic(following);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function toggle() {
    if (pending) return;
    startTransition(async () => {
      setFailed(false);
      setShown(!shown);
      const stored = await setFollowing(brandId, !shown).catch(() => false);
      if (!stored) setFailed(true);
    });
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        aria-pressed={shown}
        aria-label={t("followLabel", { brand: brandName })}
        onClick={toggle}
        className={`inline-flex min-h-11 min-w-28 items-center justify-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors ${
          shown ? "border-brand bg-brand text-on-brand" : "border-control hover:border-brand hover:bg-surface-muted"
        }`}
      >
        <span className={shown ? "text-accent" : ""}>
          <Star lit={shown} className="size-3.5" />
        </span>
        {t(shown ? "following" : "follow")}
      </button>
      <span role="status" className="text-sm text-danger">{failed && t("failed")}</span>
    </div>
  );
}
