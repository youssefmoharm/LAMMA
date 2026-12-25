"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "id" | "className"> & {
  label: string;
  name: string;
  hint?: string;
  error?: string;
};

export function TextField({ label, hint, error, type = "text", ...input }: Props) {
  const id = useId();
  const t = useTranslations("auth");
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  // Latin-only values read left to right even on an Arabic page.
  const forceLtr = type === "email" || isPassword || input.dir === "ltr";

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative" dir={forceLtr ? "ltr" : undefined}>
        <input
          {...input}
          id={id}
          type={isPassword && revealed ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`block min-h-12 w-full rounded-md border bg-surface px-3.5 py-2.5 text-base transition-colors placeholder:text-text-muted ${
            error ? "border-danger" : "border-control hover:border-brand"
          } ${isPassword ? "pe-12" : ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((value) => !value)}
            aria-label={t(revealed ? "hidePassword" : "showPassword")}
            className="absolute inset-y-0 end-0 grid w-12 place-items-center rounded-md text-text-muted hover:text-text"
          >
            {revealed ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
