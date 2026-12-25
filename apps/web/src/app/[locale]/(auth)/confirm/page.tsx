import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SubmitButton } from "@/components/submit-button";
import { confirmEmail } from "@/features/auth/actions";
import { DeadLink } from "@/features/auth/dead-link";

// The address holds a one-time token: keep it out of Referer headers and indexes.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

/** Asks for a press before using the link, because mail scanners open links too. */
export default async function ConfirmPage({ searchParams }: PageProps<"/[locale]/confirm">) {
  const { token } = await searchParams;
  const t = await getTranslations("auth");
  // Signing in with an unconfirmed address offers a new link.
  if (typeof token !== "string" || !token) return <DeadLink href="/sign-in" action={t("backToSignIn")} />;
  return (
    <form action={confirmEmail} className="space-y-5">
      <h1 className="display text-title">{t("confirmTitle")}</h1>
      <p className="text-text-muted">{t("confirmIntro")}</p>
      <input type="hidden" name="token" value={token} />
      <SubmitButton>{t("confirmAction")}</SubmitButton>
    </form>
  );
}
