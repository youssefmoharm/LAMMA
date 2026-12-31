import { fieldErrors } from "@lamma/core/validation";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import type { ErrorKey, FormState } from "./action-state";
import { recordFailure } from "./failures/record";

export const text = (form: FormData, name: string): string => String(form.get(name) ?? "");

/** Text fields as typed, to refill the form after a failure. A password is never sent back. */
export const typed = (form: FormData): Record<string, string> =>
  Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string" && !/password/i.test(entry[0])));

export const invalid = (error: z.ZodError, form: FormData): FormState => ({
  status: "error",
  fieldErrors: fieldErrors(error) as Record<string, ErrorKey>,
  values: typed(form),
});

export const failed = (form: FormData, formError: ErrorKey): FormState => ({ status: "error", formError, values: typed(form) });

/** Points at one field. */
export const wrong = (form: FormData, field: string, error: ErrorKey): FormState => ({
  status: "error",
  fieldErrors: { [field]: error },
  values: typed(form),
});

/**
 * What a form does when it is sent. If something breaks along the way, the form
 * stays filled in and asks to try again.
 */
export const formAction =
  (handle: (form: FormData) => Promise<FormState>) =>
  async (_: FormState, form: FormData): Promise<FormState> => {
    try {
      return await handle(form);
    } catch (error) {
      // Redirects are thrown too.
      unstable_rethrow(error);
      // The stack only: what hangs off an error can quote the row it failed on.
      console.error("Form failed", (error as Error).stack);
      recordFailure({ place: "form", route: null, error });
      return failed(form, "generic");
    }
  };
