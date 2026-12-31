import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { ChangePasswordForm } from "@/features/auth/forms";
import { hasPassword } from "@/lib/auth/proof";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("resetTitle") };
}

export default async function PasswordPage() {
  await requireViewer();
  const [t, present] = await Promise.all([getTranslations("auth"), hasPassword()]);
  return (
    <div className="page">
      <PageHeader title={t("resetTitle")} intro={t(present ? "resetIntro" : "addPasswordIntro")} />
      <div className="max-w-sm"><ChangePasswordForm hasPassword={present} /></div>
    </div>
  );
}
