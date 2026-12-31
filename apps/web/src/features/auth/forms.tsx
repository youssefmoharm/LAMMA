"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, type ReactNode } from "react";
import { ButtonLink, buttonStyles } from "@/components/button";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { Link } from "@/i18n/navigation";
import { idle, type FormState } from "@/lib/action-state";
import { changePassword, requestPasswordReset, resendConfirmation, resetPassword, signIn, signInWithGoogle, signUp } from "./actions";

function useFieldError(state: FormState) {
  const t = useTranslations("errors");
  return (name: string) => {
    const key = state.fieldErrors?.[name];
    return key ? t(key) : undefined;
  };
}

function FormError({ state }: { state: FormState }) {
  const t = useTranslations("errors");
  return state.formError ? <Notice tone="danger">{t(state.formError)}</Notice> : null;
}

function GoogleOption({ next }: { next?: string }) {
  const t = useTranslations("auth");
  return (
    <>
      <form action={signInWithGoogle}>
        {next && <input type="hidden" name="next" value={next} />}
        <button type="submit" className={buttonStyles("secondary", "w-full")}>
          {t("google")}
        </button>
      </form>
      <p className="my-5 flex items-center gap-3 text-sm text-text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        {t("or")}
      </p>
    </>
  );
}

function CheckEmail({ message, email, canResend }: { message: string; email: string; canResend?: boolean }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resendConfirmation, idle);
  return (
    <div className="animate-rise space-y-5">
      <div role="status">
        <h1 className="display text-title">{t("checkTitle")}</h1>
        <p className="mt-3">{message}</p>
      </div>
      <p className="text-text-muted">{t("checkSpam")}</p>
      {canResend && (
        <form action={action} className="space-y-3">
          <input type="hidden" name="email" value={email} />
          <SubmitButton variant="secondary">{t("resend")}</SubmitButton>
          <FormError state={state} />
          {state.status === "success" && <Notice tone="success">{t("resent")}</Notice>}
        </form>
      )}
      <ButtonLink href="/sign-in" variant="quiet">
        {t("backToSignIn")}
      </ButtonLink>
    </div>
  );
}

const Heading = ({ title, intro }: { title: string; intro?: string }) => (
  <header className="mb-8">
    <h1 className="display text-title">{title}</h1>
    {intro && <p className="mt-2 text-text-muted">{intro}</p>}
  </header>
);

const Aside = ({ children }: { children: ReactNode }) => <p className="mt-8 text-text-muted">{children}</p>;
const inlineLink = "font-semibold text-brand underline underline-offset-4";

const notices = {
  oauth: { tone: "danger", text: "oauthFailed" },
  expired: { tone: "neutral", text: "signedOutNotice" },
  confirmed: { tone: "success", text: "confirmed" },
} as const;

export function SignInForm({ next, google, notice }: { next?: string; google: boolean; notice?: keyof typeof notices }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(signIn, idle);
  const error = useFieldError(state);
  return (
    <>
      <Heading title={t("signInTitle")} />
      {notice && (
        <div className="mb-6"><Notice tone={notices[notice].tone}>{t(notices[notice].text)}</Notice></div>
      )}
      {google && <GoogleOption next={next} />}
      <form action={action} className="space-y-5" noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <TextField label={t("email")} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={error("email")} />
        <TextField label={t("password")} name="password" type="password" autoComplete="current-password" required error={error("password")} />
        <FormError state={state} />
        <SubmitButton className="w-full">{t("signIn")}</SubmitButton>
      </form>
      {state.values?.unconfirmed && <Unconfirmed email={state.values.email ?? ""} />}
      <p className="mt-4">
        <Link href="/forgot-password" className={inlineLink}>{t("forgot")}</Link>
      </p>
      <Aside>
        {t("noAccount")} <Link href={{ pathname: "/sign-up", query: next ? { next } : {} }} className={inlineLink}>{t("signUp")}</Link>
      </Aside>
    </>
  );
}

function Unconfirmed({ email }: { email: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resendConfirmation, idle);
  return (
    <form action={action} className="mt-5 space-y-3">
      <Notice tone={state.status === "success" ? "success" : "neutral"}>
        {t(state.status === "success" ? "resent" : "unconfirmed")}
      </Notice>
      <input type="hidden" name="email" value={email} />
      <SubmitButton variant="secondary">{t("resend")}</SubmitButton>
      <FormError state={state} />
    </form>
  );
}

/** The page is made ahead of time for everyone, so what its address says is read in the browser. */
export function SignUpForm({ google }: { google: boolean }) {
  return <Suspense fallback={<SignUp google={google} />}><SignUpFromPage google={google} /></Suspense>;
}

function SignUpFromPage({ google }: { google: boolean }) {
  return <SignUp google={google} next={useSearchParams().get("next") ?? undefined} />;
}

function SignUp({ google, next }: { google: boolean; next?: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(signUp, idle);
  const error = useFieldError(state);
  const email = state.values?.email ?? "";
  if (state.status === "success") {
    return <CheckEmail message={t("checkSignUp", { email: `\u2068${email}\u2069` })} email={email} canResend />;
  }
  return (
    <>
      <Heading title={t("signUpTitle")} intro={t("signUpIntro")} />
      <p className="mb-6 text-sm text-text-muted">
        {t.rich("agree", {
          terms: (chunks) => <Link href="/terms" className={inlineLink}>{chunks}</Link>,
          privacy: (chunks) => <Link href="/privacy" className={inlineLink}>{chunks}</Link>,
        })}
      </p>
      {google && <GoogleOption next={next} />}
      <form action={action} className="space-y-5" noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <TextField label={t("name")} name="displayName" autoComplete="given-name" maxLength={60} hint={t("nameHint")} defaultValue={state.values?.displayName} error={error("displayName")} />
        <TextField label={t("email")} name="email" type="email" autoComplete="email" required defaultValue={email} error={error("email")} />
        <TextField label={t("password")} name="password" type="password" autoComplete="new-password" required hint={t("passwordHint")} error={error("password")} />
        <FormError state={state} />
        <SubmitButton className="w-full">{t("signUp")}</SubmitButton>
      </form>
      <Aside>
        {t("haveAccount")} <Link href={{ pathname: "/sign-in", query: next ? { next } : {} }} className={inlineLink}>{t("signIn")}</Link>
      </Aside>
    </>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(requestPasswordReset, idle);
  const error = useFieldError(state);
  if (state.status === "success") {
    const email = state.values?.email ?? "";
    return <CheckEmail message={t("checkReset", { email: `\u2068${email}\u2069` })} email={email} />;
  }
  return (
    <>
      <Heading title={t("forgotTitle")} intro={t("forgotIntro")} />
      <form action={action} className="space-y-5" noValidate>
        <TextField label={t("email")} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={error("email")} />
        <FormError state={state} />
        <SubmitButton className="w-full">{t("sendLink")}</SubmitButton>
      </form>
      <Aside>
        <Link href="/sign-in" className={inlineLink}>{t("backToSignIn")}</Link>
      </Aside>
    </>
  );
}

/** The new password, whichever way the visitor got here. */
function NewPassword({ error }: { error?: string }) {
  const t = useTranslations("auth");
  return <TextField label={t("newPassword")} name="password" type="password" autoComplete="new-password" required hint={t("passwordHint")} error={error} />;
}

/** Opened from an email. */
export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resetPassword, idle);
  const error = useFieldError(state);
  return (
    <>
      <Heading title={t("resetTitle")} intro={t("resetIntro")} />
      <form action={action} className="space-y-5" noValidate>
        <input type="hidden" name="token" value={token} />
        <NewPassword error={error("password")} />
        <FormError state={state} />
        <SubmitButton className="w-full">{t("savePassword")}</SubmitButton>
      </form>
    </>
  );
}

/** Opened from settings. */
export function ChangePasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(changePassword, idle);
  const error = useFieldError(state);
  if (state.status === "success") {
    return (
      <div className="space-y-6">
        <Notice tone="success">{t("passwordChanged")}</Notice>
        <ButtonLink href="/settings" variant="secondary">{t("backToAccount")}</ButtonLink>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5" noValidate>
      {hasPassword && (
        <TextField label={t("currentPassword")} name="currentPassword" type="password" autoComplete="current-password" required error={error("currentPassword")} />
      )}
      <NewPassword error={error("password")} />
      <FormError state={state} />
      <SubmitButton>{t("savePassword")}</SubmitButton>
      {hasPassword && <p><Link href="/forgot-password" className={inlineLink}>{t("forgot")}</Link></p>}
    </form>
  );
}
