"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

/** Blocks repeat submissions while the form's action is running. In a form with several, only the pressed one says so. */
export function SubmitButton({ children, ...props }: ComponentProps<typeof Button>) {
  const { pending, data } = useFormStatus();
  const pressed = pending && (!props.name || data.get(props.name) === props.value);
  const t = useTranslations("common");
  return (
    <Button
      {...props}
      type="submit"
      aria-disabled={pending}
      onClick={(event) => pending && event.preventDefault()}
    >
      {children}
      {pressed && (
        <span role="status" className="inline-flex">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-current border-e-transparent"
          />
          <span className="sr-only">{t("loading")}</span>
        </span>
      )}
    </Button>
  );
}
