import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/features/auth/forms";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signIn") };
}

export default async function SignInPage({ searchParams }: PageProps<"/[locale]/sign-in">) {
  const { next, error, expired, confirmed } = await searchParams;
  return (
    <SignInForm
      next={typeof next === "string" ? next : undefined}
      google={env.google !== null}
      notice={error ? "oauth" : expired ? "expired" : confirmed ? "confirmed" : undefined}
    />
  );
}
