import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ButtonLink, buttonStyles } from "@/components/button";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { proveWithGoogle } from "@/features/account/actions";
import { DeleteAccountForm } from "@/features/account/delete-form";
import { getProof } from "@/lib/auth/proof";
import { requireViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("deletion");
  return { title: t("title") };
}

const gone = ["goneAccount", "goneLibrary", "goneTyped"] as const;

export default async function DeleteAccountPage({ searchParams }: PageProps<"/[locale]/settings/delete">) {
  const viewer = await requireViewer();
  const [t, tAuth, tSettings, proof, { error }] = await Promise.all([
    getTranslations("deletion"), getTranslations("auth"), getTranslations("settings"), getProof(), searchParams,
  ]);
  // Without a session any more, the form says so when it is sent.
  const needs = proof?.needs ?? "password";
  const email = `\u2068${viewer.email}\u2069`;
  return (
    <div className="page">
      <PageHeader title={t("title")} intro={t("intro")} />
      <div className="max-w-xl space-y-8">
        <section>
          <h2 className="text-section font-semibold">{t("goneTitle")}</h2>
          <ul className="mt-3 list-disc space-y-1.5 ps-5">{gone.map((key) => <li key={key}>{t(key)}</li>)}</ul>
        </section>
        <section>
          <h2 className="text-section font-semibold">{t("staysTitle")}</h2>
          <p className="mt-3">{t("stays")}</p>
        </section>
        <section className="border-y border-line py-6">
          <p className="mb-4">{t("copyFirst")}</p>
          <a href="/my-lamma.json" className={buttonStyles("secondary")}>{tSettings("download")}</a>
        </section>
        {typeof error === "string" && <Notice tone="danger">{tAuth("oauthFailed")}</Notice>}
        {needs === "google" && (
          <form action={proveWithGoogle} className="space-y-4">
            <p>{t("proveGoogle", { email })}</p>
            <SubmitButton variant="secondary">{tAuth("google")}</SubmitButton>
          </form>
        )}
        {needs === "add-password" && (
          <div className="space-y-4">
            <p>{t("provePassword", { email })}</p>
            <ButtonLink href="/settings/password" variant="secondary">{tSettings("changePassword")}</ButtonLink>
          </div>
        )}
        {(needs === "password" || needs === "none") && <DeleteAccountForm email={viewer.email} asksPassword={needs === "password"} />}
      </div>
    </div>
  );
}
