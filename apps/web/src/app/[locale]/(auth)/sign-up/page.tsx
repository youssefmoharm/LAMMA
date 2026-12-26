import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/features/auth/forms";
import { fixLocale } from "@/i18n/static-locale";
import { env } from "@/lib/env";

export async function generateMetadata({ params }: PageProps<"/[locale]/sign-up">): Promise<Metadata> {
  await fixLocale(params);
  const t = await getTranslations("auth");
  return { title: t("signUp") };
}

export default async function SignUpPage({ params }: PageProps<"/[locale]/sign-up">) {
  await fixLocale(params);
  return <SignUpForm google={env.google !== null} />;
}
