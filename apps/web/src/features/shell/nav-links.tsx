"use client";

import { Compass, House, Plus, Sparkle, Tag } from "lucide-react";
import { useTranslations } from "next-intl";
import { Star } from "@/components/star";
import { Link, usePathname } from "@/i18n/navigation";

const useIsActive = () => {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
};

const desktop = ["home", "discover", "brands", "saved", "collections"] as const;

export function DesktopNav() {
  const t = useTranslations("nav");
  const isActive = useIsActive();
  return (
    <nav aria-label={t("main")} className="hidden lg:block">
      <ul className="flex">
        {desktop.map((name) => {
          const active = isActive(`/${name}`);
          return (
            <li key={name}>
              <Link
                href={`/${name}`}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-11 items-center px-3.5 text-[0.9375rem] font-semibold transition-colors ${
                  active ? "text-brand" : "text-text-muted hover:text-text"
                }`}
              >
                {t(name)}
                {active && (
                  <span className="absolute inset-x-0 -bottom-1 grid place-items-center text-brand">
                    <Star className="size-2.5" />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const mobile = [
  { name: "home", label: "home", icon: House },
  { name: "discover", label: "discover", icon: Compass },
  { name: "add", label: "addShort", icon: Plus },
  { name: "brands", label: "brands", icon: Tag },
  { name: "saved", label: "saved", icon: Sparkle },
] as const;

/** Collections sit beside Saved on small screens; see LibraryTabs. */
export function MobileNav() {
  const t = useTranslations("nav");
  const isActive = useIsActive();
  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {mobile.map(({ name, label, icon: Icon }) => {
          const active = isActive(`/${name}`) || (name === "saved" && isActive("/collections"));
          const isAdd = name === "add";
          return (
            <li key={name}>
              <Link
                href={`/${name}`}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${
                  active || isAdd ? "text-brand" : "text-text-muted"
                }`}
              >
                <span className={isAdd ? "rounded-md bg-brand px-3 py-1 text-on-brand" : "py-1"}>
                  <Icon className="size-5" strokeWidth={active || isAdd ? 2.25 : 1.75} aria-hidden="true" />
                </span>
                {t(label)}
                {active && !isAdd && <Star className="absolute top-1.5 ms-8 size-2.5" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function LibraryTabs() {
  const t = useTranslations("nav");
  const isActive = useIsActive();
  return (
    <nav aria-label={t("library")} className="mb-8 flex gap-6 border-b border-line lg:hidden">
      {(["saved", "collections"] as const).map((name) => {
        const active = isActive(`/${name}`);
        return (
          <Link
            key={name}
            href={`/${name}`}
            aria-current={active ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-2 font-semibold ${
              active ? "border-brand text-brand" : "border-transparent text-text-muted"
            }`}
          >
            {t(name)}
          </Link>
        );
      })}
    </nav>
  );
}
