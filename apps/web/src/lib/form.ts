import { fieldErrors } from "@lamma/core/validation";
import type { z } from "zod";
import type { ErrorKey, FormState } from "./action-state";

export const text = (form: FormData, name: string): string => String(form.get(name) ?? "");

/** Text fields as typed, to refill the form after a failure. */
export const typed = (form: FormData): Record<string, string> =>
  Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string"));

export const invalid = (error: z.ZodError, form: FormData): FormState => ({
  status: "error",
  fieldErrors: fieldErrors(error) as Record<string, ErrorKey>,
  values: typed(form),
});
