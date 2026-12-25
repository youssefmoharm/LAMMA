import type { AuthError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/action-state";

/** Maps Supabase Auth failures to copy a shopper can act on. */
export function authFailure(error: AuthError, values?: Record<string, string>): FormState {
  switch (error.code) {
    case "invalid_credentials":
      return { status: "error", formError: "credentials", values };
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return { status: "error", formError: "rateLimit", values };
    case "weak_password":
      return { status: "error", fieldErrors: { password: "passwordWeak" }, values };
    case "same_password":
      return { status: "error", fieldErrors: { password: "passwordSame" }, values };
    case "email_address_invalid":
      return { status: "error", fieldErrors: { email: "email" }, values };
    case "reauthentication_needed":
      return { status: "error", formError: "reauth", values };
    default:
      // The code is safe to log; the message can contain an email address.
      console.error("Auth request failed", { code: error.code, status: error.status });
      return { status: "error", formError: "generic", values };
  }
}
