"use client";

import { useTranslations } from "next-intl";
import { Star } from "@/components/star";
import { setFollowing } from "@/features/library/actions";
import { useLibrary } from "@/features/library/library-provider";
import { useMark } from "@/features/library/use-mark";

type Props = {
  brand: { id: string; name: string; isFollowed: boolean };
  /** On forest, where pressing it is the one bright thing. */
  onDark?: boolean;
};

const looks = {
  light: { on: "border-brand bg-brand text-on-brand", off: "border-control hover:border-brand hover:bg-surface-muted" },
  dark: { on: "border-on-brand/60 text-on-brand hover:border-on-brand", off: "border-accent bg-accent text-brand hover:border-on-brand hover:bg-on-brand" },
};

export function FollowButton({ brand, onDark = false }: Props) {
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
        looks[onDark ? "dark" : "light"][on ? "on" : "off"]
      }`}
    >
      <span className={on ? "text-accent" : ""}><Star lit={on} className="size-3.5" /></span>
      {t(on ? "following" : "follow")}
    </button>
  );
}
