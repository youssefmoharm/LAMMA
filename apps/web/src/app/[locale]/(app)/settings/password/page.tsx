import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { ChangePasswordForm } from "@/features/auth/forms";
import { auth } from "@/lib/auth";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("resetTitle") };
}

export default async function PasswordPage() {
  await requireViewer();
  const [t, logins] = await Promise.all([getTranslations("auth"), auth.api.listUserAccounts({ headers: await headers() })]);
  const hasPassword = logins.some((login) => login.providerId === "credential");
  return (
    <div className="page">
      <PageHeader title={t("resetTitle")} intro={t(hasPassword ? "resetIntro" : "addPasswordIntro")} />
      <div className="max-w-sm"><ChangePasswordForm hasPassword={hasPassword} /></div>
    </div>
  );
}
