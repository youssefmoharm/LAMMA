import type { useTranslations } from "next-intl";

export type ErrorKey = Parameters<ReturnType<typeof useTranslations<"errors">>>[0];

/** What every form action returns. `values` refills the form after a failure. */
export type FormState = {
  status: "idle" | "error" | "success";
  formError?: ErrorKey;
  fieldErrors?: Record<string, ErrorKey>;
  values?: Record<string, string>;
};

export const idle: FormState = { status: "idle" };
