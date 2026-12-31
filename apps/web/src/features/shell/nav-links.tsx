"use client";

import { Compass, House, LogIn, Plus, Sparkle, Tag, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Star } from "@/components/star";
import { Link, usePathname } from "@/i18n/navigation";

type Label = Parameters<ReturnType<typeof useTranslations<"nav">>>[0];
type Entry = { href: string; label: Label };
type Tab = Entry & { icon: LucideIcon; /** Other sections that light it up. */ also?: string };

const inside = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The entry this page belongs to. The longest address wins, so that Brands does not also light up Discover. */
function useActive(entries: readonly (Entry & { also?: string })[]): string | undefined {
  const pathname = usePathname();
  return entries
    .filter(({ href, also }) => inside(pathname, href) || (also !== undefined && inside(pathname, also)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

const shopperLinks: Entry[] = [
  { href: "/home", label: "home" },
  { href: "/discover", label: "discover" },
  { href: "/brands", label: "brands" },
  { href: "/saved", label: "saved" },
  { href: "/collections", label: "collections" },
];
const visitorLinks: Entry[] = [
  { href: "/discover", label: "discover" },
  { href: "/discover/brands", label: "allBrands" },
];

export function DesktopNav({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("nav");
  const links = signedIn ? shopperLinks : visitorLinks;
  const current = useActive(links);
  return (
    <nav aria-label={t("main")} className="hidden lg:block">
      <ul className="flex">
        {links.map(({ href, label }) => {
          const active = href === current;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-11 items-center px-3.5 text-[0.9375rem] font-semibold transition-colors ${
                  active ? "text-brand" : "text-text-muted hover:text-text"
                }`}
              >
                {t(label)}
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

const shopperTabs: Tab[] = [
  { href: "/home", label: "home", icon: House },
  { href: "/discover", label: "discover", icon: Compass },
  { href: "/add", label: "addShort", icon: Plus },
  { href: "/brands", label: "brands", icon: Tag },
  { href: "/saved", label: "saved", icon: Sparkle, also: "/collections" },
];
const visitorTabs: Tab[] = [
  { href: "/discover", label: "discover", icon: Compass },
  { href: "/discover/brands", label: "allBrands", icon: Tag },
  { href: "/sign-in", label: "signIn", icon: LogIn },
];

/** Collections sit beside Saved on small screens; see LibraryTabs. */
export function MobileNav({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("nav");
  const tabs = signedIn ? shopperTabs : visitorTabs;
  const current = useActive(tabs);
  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === current;
          const isAdd = href === "/add";
          return (
            <li key={href}>
              <Link
                href={href}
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
  const pathname = usePathname();
  return (
    <nav aria-label={t("library")} className="mb-8 flex gap-6 border-b border-line lg:hidden">
      {(["saved", "collections"] as const).map((name) => {
        const active = inside(pathname, `/${name}`);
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
