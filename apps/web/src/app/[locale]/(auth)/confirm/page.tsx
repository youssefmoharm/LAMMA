import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button";
import { SubmitButton } from "@/components/submit-button";
import { confirmEmailLink } from "@/features/auth/actions";

// The address holds a one-time token: keep it out of Referer headers and indexes.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

export default async function ConfirmPage({ searchParams }: PageProps<"/[locale]/confirm">) {
  const { token_hash: token, type, expired } = await searchParams;
  const t = await getTranslations("auth");
  const recovery = type === "recovery";

  if (expired || typeof token !== "string" || !token) {
    return (
      <div className="space-y-5">
        <h1 className="display text-title">{t("linkExpiredTitle")}</h1>
        <p className="text-text-muted">{t("linkExpired")}</p>
        {/* Signing in with an unconfirmed address offers a new confirmation link. */}
        <ButtonLink href={recovery ? "/forgot-password" : "/sign-in"}>
          {t(recovery ? "requestNewLink" : "backToSignIn")}
        </ButtonLink>
      </div>
    );
  }
  return (
    <form action={confirmEmailLink} className="space-y-5">
      <h1 className="display text-title">{t(recovery ? "recoveryTitle" : "confirmTitle")}</h1>
      <p className="text-text-muted">{t(recovery ? "recoveryIntro" : "confirmIntro")}</p>
      <input type="hidden" name="token_hash" value={token} />
      <input type="hidden" name="type" value={recovery ? "recovery" : "email"} />
      <SubmitButton>{t(recovery ? "recoveryAction" : "confirmAction")}</SubmitButton>
    </form>
  );
}
