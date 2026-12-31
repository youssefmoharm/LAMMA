import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { ButtonLink } from "@/components/button";
import { LocaleSwitch } from "@/components/locale-switch";
import { BrandLockup } from "@/components/logo";
import { AlertsLink } from "@/features/alerts/alerts-link";
import { LibraryProvider } from "@/features/library/library-provider";
import { InstallListener } from "@/features/shell/install";
import { DesktopNav, MobileNav } from "@/features/shell/nav-links";
import { JoinLink } from "@/features/visitors/join-links";
import { Link } from "@/i18n/navigation";
import { getViewer, type Viewer } from "@/lib/viewer";

async function ShopperActions({ viewer }: { viewer: Viewer }) {
  const t = await getTranslations("nav");
  return (
    <>
      <ButtonLink href="/add" className="max-lg:hidden">
        <Plus className="size-4" aria-hidden="true" />
        {t("add")}
      </ButtonLink>
      <AlertsLink count={viewer.newAlerts} />
      <Link href="/settings" aria-label={t("account")} className="grid size-11 place-items-center rounded-full">
        <Avatar url={viewer.avatarUrl} name={viewer.displayName} className="size-9" />
      </Link>
    </>
  );
}

const VisitorActions = () => (
  <Suspense>
    <JoinLink to="sign-in" variant="quiet" className="max-lg:hidden" />
    <JoinLink to="sign-up" />
  </Suspense>
);

/** Around every page of the app, for shoppers and visitors. Pages that need an account ask for one in their own section's layout. */
export default async function AppLayout({ children }: LayoutProps<"/[locale]">) {
  const viewer = await getViewer();
  const signedIn = viewer !== null;
  const t = await getTranslations();
  return (
    <LibraryProvider signedIn={signedIn}>
      <InstallListener />
      <a href="#content" className="sr-only z-30 rounded-md bg-brand px-4 py-3 text-on-brand focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        {t("common.skipToContent")}
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-background">
        <div className="page flex h-16 items-center gap-1 sm:gap-6">
          <Link href={signedIn ? "/home" : "/"} aria-label={t("common.home")} className="flex min-h-11 items-center"><BrandLockup /></Link>
          <DesktopNav signedIn={signedIn} />
          <div className="ms-auto flex items-center max-sm:gap-0 sm:gap-3">
            <Suspense><LocaleSwitch signedIn={signedIn} /></Suspense>
            {viewer ? <ShopperActions viewer={viewer} /> : <VisitorActions />}
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="min-h-[70svh] pb-32 outline-none lg:pb-24">{children}</main>
      <MobileNav signedIn={signedIn} />
    </LibraryProvider>
  );
}
