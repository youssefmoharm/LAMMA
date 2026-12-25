"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useRef } from "react";
import { Avatar } from "@/components/avatar";
import { buttonStyles } from "@/components/button";
import { Notice } from "@/components/notice";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { idle, type FormState } from "@/lib/action-state";
import { updateAvatar, updateNotifications, updateProfile } from "./actions";

function Outcome({ state }: { state: FormState }) {
  const t = useTranslations();
  if (state.formError) return <Notice tone="danger">{t(`errors.${state.formError}`)}</Notice>;
  if (state.status === "success") return <Notice tone="success">{t("settings.saved")}</Notice>;
  return null;
}

export function AvatarForm({ url, name }: { url: string | null; name: string | null }) {
  const t = useTranslations("settings");
  const [state, action, pending] = useActionState(updateAvatar, idle);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  return (
    <form ref={form} action={action} className="flex flex-wrap items-center gap-5">
      <Avatar url={url} name={name} className="size-20 text-2xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <input
            id={id}
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            className="peer sr-only"
            disabled={pending}
            aria-describedby={`${id}-hint`}
            onChange={() => form.current?.requestSubmit()}
          />
          <label
            htmlFor={id}
            className={buttonStyles("secondary", "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-brand peer-disabled:opacity-55")}
          >
            {t("changePhoto")}
          </label>
          {url && (
            <SubmitButton variant="quiet" name="intent" value="remove">{t("removePhoto")}</SubmitButton>
          )}
        </div>
        <p id={`${id}-hint`} className="text-sm text-text-muted">{t("photoHint")}</p>
        <Outcome state={state} />
      </div>
    </form>
  );
}

export function ProfileForm({ displayName, username }: { displayName: string; username: string }) {
  const t = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const tErrors = useTranslations("errors");
  const [state, action] = useActionState(updateProfile, idle);
  const values = state.values ?? { displayName, username };
  const error = (name: string) => {
    const key = state.fieldErrors?.[name];
    return key && tErrors(key);
  };
  return (
    <form action={action} className="space-y-5" noValidate>
      <TextField label={tAuth("name")} name="displayName" autoComplete="given-name" maxLength={60} defaultValue={values.displayName} error={error("displayName")} />
      <TextField label={t("username")} name="username" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} hint={t("usernameHint")} defaultValue={values.username} error={error("username")} />
      <Outcome state={state} />
      <SubmitButton>{t("saveProfile")}</SubmitButton>
    </form>
  );
}

const choices = ["newProducts", "priceChanges", "availability", "promotions"] as const;
export type NotificationChoices = Record<(typeof choices)[number], boolean>;

export function NotificationsForm({ current }: { current: NotificationChoices }) {
  const t = useTranslations("settings");
  const [state, action] = useActionState(updateNotifications, idle);
  return (
    <form action={action} className="space-y-5">
      <div className="divide-y divide-line border-y border-line">
        {choices.map((name) => (
          <label key={`${name}-${current[name]}`} className="flex min-h-14 items-center justify-between gap-6 py-3">
            <span>{t(name)}</span>
            <input type="checkbox" name={name} defaultChecked={current[name]} className="size-5 shrink-0 accent-brand" />
          </label>
        ))}
      </div>
      <Outcome state={state} />
      <SubmitButton>{t("saveNotifications")}</SubmitButton>
    </form>
  );
}
