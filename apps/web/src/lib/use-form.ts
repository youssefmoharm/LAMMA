"use client";

import { useTranslations } from "next-intl";
import { useActionState, type FormEvent } from "react";
import { idle, type FormState } from "./action-state";

/** A form action with its translated errors. */
export function useForm(action: (state: FormState, form: FormData) => Promise<FormState>) {
  const t = useTranslations("errors");
  const [state, submit] = useActionState(action, idle);
  const error = (name: string) => {
    const key = state.fieldErrors?.[name];
    return key && t(key);
  };
  // React clears a form after its action, which would also untick every box
  // when something needs correcting. Cancelling the reset keeps it all.
  const form = { action: submit, noValidate: true, onReset: (event: FormEvent) => event.preventDefault() };
  return { state, form, error };
}
