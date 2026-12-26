import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DeadLink } from "@/features/auth/dead-link";
import { ResetPasswordForm } from "@/features/auth/forms";
import { canReset } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  // The address holds a one-time token: keep it out of Referer headers and indexes.
  return { title: t("resetTitle"), referrer: "no-referrer", robots: { index: false } };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/[locale]/reset-password">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !(await canReset(token))) {
    const t = await getTranslations("auth");
    return <DeadLink href="/forgot-password" action={t("requestNewLink")} />;
  }
  return <ResetPasswordForm token={token} />;
}
