import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { ButtonLink } from "@/components/button";
import { LocaleSwitch } from "@/components/locale-switch";
import { BrandLockup } from "@/components/logo";
import { LibraryProvider } from "@/features/library/library-provider";
import { getAvatarUrl } from "@/features/settings/avatar";
import { DesktopNav, MobileNav } from "@/features/shell/nav-links";
import { Link, redirect } from "@/i18n/navigation";
import { requireViewer } from "@/lib/viewer";

export default async function AppLayout({ children }: LayoutProps<"/[locale]">) {
  const viewer = await requireViewer();
  if (!viewer.onboarded) redirect({ href: "/onboarding", locale: await getLocale() });
  const [t, avatarUrl] = await Promise.all([getTranslations(), getAvatarUrl(viewer.avatarPath)]);
  return (
    <LibraryProvider>
      <a href="#content" className="sr-only z-30 rounded-md bg-brand px-4 py-3 text-on-brand focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        {t("common.skipToContent")}
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-background">
        <div className="page flex h-16 items-center gap-6">
          <Link href="/home" aria-label={t("common.home")} className="flex min-h-11 items-center"><BrandLockup /></Link>
          <DesktopNav />
          <div className="ms-auto flex items-center gap-2 sm:gap-3">
            <Suspense><LocaleSwitch signedIn /></Suspense>
            <ButtonLink href="/add" className="max-lg:hidden">
              <Plus className="size-4" aria-hidden="true" />
              {t("nav.add")}
            </ButtonLink>
            <Link href="/settings" aria-label={t("nav.account")} className="grid size-11 place-items-center rounded-full">
              <Avatar url={avatarUrl} name={viewer.displayName} className="size-9" />
            </Link>
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="min-h-[70svh] pb-32 outline-none lg:pb-24">{children}</main>
      <MobileNav />
    </LibraryProvider>
  );
}
