import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { ButtonLink } from "@/components/button";
import { LocaleSwitch } from "@/components/locale-switch";
import { PageHeader } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { getRoles } from "@/features/admin/data";
import { signOut } from "@/features/auth/actions";
import { getInterestIds, getCategories } from "@/features/catalogue";
import { AvatarForm, NotificationsForm, ProfileForm } from "@/features/settings/forms";
import { Link } from "@/i18n/navigation";
import { runAs } from "@/lib/database";
import { canSendEmail } from "@/lib/mail";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

function Section({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-line py-10 md:grid-cols-[1fr_2fr] md:gap-12">
      <div>
        <h2 className="text-section font-semibold">{title}</h2>
        {intro && <p className="mt-2 text-sm text-text-muted">{intro}</p>}
      </div>
      <div className="max-w-lg space-y-8">{children}</div>
    </section>
  );
}

/** Said only while it is true. Asking the mail server can take a moment, so the page does not wait for it. */
async function EmailedToo() {
  const [works, t] = await Promise.all([canSendEmail(), getTranslations("settings")]);
  return works ? <> {t("notificationsEmail")}</> : null;
}

export default async function SettingsPage() {
  const [viewer, locale, t] = await Promise.all([requireViewer(), getLocale(), getTranslations("settings")]);
  const [preferences, options, interestIds, tHome, tAdmin, roles] = await Promise.all([
    runAs(viewer.id, (db) =>
      db
        .selectFrom("user_preferences")
        .select(["notify_new_products", "notify_price_changes", "notify_availability", "notify_promotions"])
        .where("user_id", "=", viewer.id)
        .executeTakeFirstOrThrow(),
    ),
    getCategories(locale, true),
    getInterestIds(),
    getTranslations("home"),
    getTranslations("admin"),
    getRoles(),
  ]);
  const interests = options.filter((option) => interestIds.includes(option.id));

  return (
    <div className="page">
      <PageHeader title={t("title")}>
        {roles.length > 0 && <ButtonLink href="/admin" variant="secondary">{tAdmin("link")}</ButtonLink>}
      </PageHeader>
      <Section title={t("profile")}>
        <AvatarForm url={viewer.avatarUrl} name={viewer.displayName} />
        <ProfileForm displayName={viewer.displayName ?? ""} username={viewer.username ?? ""} />
      </Section>
      <Section title={t("interests")}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>{interests.length ? interests.map((interest) => interest.name).join(locale === "ar" ? "، " : ", ") : tHome("noInterests")}</p>
          <ButtonLink href="/settings/interests" variant="secondary">
            {tHome(interests.length ? "editInterests" : "pickInterests")}
          </ButtonLink>
        </div>
      </Section>
      <Section title={t("language")}>
        <Suspense><LocaleSwitch signedIn className="-ms-2 underline underline-offset-4" /></Suspense>
      </Section>
      <Section
        title={t("notifications")}
        intro={
          <>
            {t.rich("notificationsIntro", { link: (words) => <Link href="/alerts" className="underline underline-offset-4">{words}</Link> })}
            <Suspense><EmailedToo /></Suspense>
          </>
        }
      >
        <NotificationsForm
          current={{
            newProducts: preferences.notify_new_products,
            priceChanges: preferences.notify_price_changes,
            availability: preferences.notify_availability,
            promotions: preferences.notify_promotions,
          }}
        />
      </Section>
      <Section title={t("security")}>
        <p className="break-words">{t("signedInAs", { email: `\u2068${viewer.email}\u2069` })}</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/settings/password" variant="secondary">{t("changePassword")}</ButtonLink>
          <form action={signOut}><SubmitButton variant="secondary">{t("signOut")}</SubmitButton></form>
        </div>
      </Section>
    </div>
  );
}
