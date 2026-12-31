"use client";

import { Bell } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";

/** `count` comes with the page around it, which stays put while the shopper moves on. So the link remembers what was opened. */
export function AlertsLink({ count }: { count: number }) {
  const t = useTranslations("alerts");
  const locale = useLocale();
  const active = usePathname() === "/alerts";
  const [opened, setOpened] = useState(0);
  if (active && opened !== count) setOpened(count);
  const fresh = active || opened === count ? 0 : count;
  return (
    <Link
      href="/alerts"
      aria-label={fresh > 0 ? t("newCount", { count: fresh }) : t("title")}
      aria-current={active ? "page" : undefined}
      className={`relative grid size-11 place-items-center rounded-full transition-colors ${active ? "text-brand" : "text-text-muted hover:text-text"}`}
    >
      <Bell className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      {fresh > 0 && (
        <span className="absolute end-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-semibold text-accent tabular-nums" aria-hidden="true">
          {fresh > 9 ? `${formatNumber(9, locale)}+` : formatNumber(fresh, locale)}
        </span>
      )}
    </Link>
  );
}
