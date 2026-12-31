"use client";

import { useTranslations } from "next-intl";
import { Star } from "@/components/star";
import { setFollowing } from "@/features/library/actions";
import { useLibrary } from "@/features/library/library-provider";
import { useMark } from "@/features/library/use-mark";

type Props = { brand: { id: string; name: string; isFollowed: boolean } };

export function FollowButton({ brand }: Props) {
  const t = useTranslations("brands");
  const { notify, refreshLists, invite } = useLibrary();
  const { on, pending, set } = useMark(brand.id, brand.isFollowed);

  async function toggle() {
    if (invite) return invite();
    if (pending) return;
    const stored = await set(!on, () => setFollowing(brand.id, !on), Boolean);
    if (stored) refreshLists();
    else notify(t("failed"));
  }

  return (
    <button
      type="button"
      aria-haspopup={invite ? "dialog" : undefined}
      aria-pressed={on}
      aria-label={t("followLabel", { brand: brand.name })}
      onClick={toggle}
      className={`inline-flex min-h-11 min-w-28 shrink-0 items-center justify-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors ${
        on ? "border-brand bg-brand text-on-brand" : "border-control hover:border-brand hover:bg-surface-muted"
      }`}
    >
      <span className={on ? "text-accent" : ""}><Star lit={on} className="size-3.5" /></span>
      {t(on ? "following" : "follow")}
    </button>
  );
}
