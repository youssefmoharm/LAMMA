"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const sections = ["overview", "brands", "products", "categories", "reports", "links", "failures", "staff"] as const;

export function AdminNav({ showStaff }: { showStaff: boolean }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <nav aria-label={t("nav")} className="overflow-x-auto border-b border-line">
      <ul className="flex gap-6">
        {sections.filter((name) => name !== "staff" || showStaff).map((name) => {
          const href = name === "overview" ? "/admin" : `/admin/${name}`;
          const active = name === "overview" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={name}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 items-center border-b-2 font-semibold whitespace-nowrap -outline-offset-2 ${active ? "border-brand text-brand" : "border-transparent text-text-muted hover:text-text"}`}
              >
                {t(name)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
