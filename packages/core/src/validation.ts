import { z } from "zod";

/**
 * Input rules shared by web and mobile. Messages are translation keys under
 * `errors`, never display text.
 */
const reservedUsernames = new Set([
  "admin", "administrator", "api", "help", "lamma", "moderator", "official", "root", "support",
]);

export const emailSchema = z.string().trim().toLowerCase().max(254, "email").pipe(z.email("email"));

// bcrypt ignores input past 72 bytes, so longer passwords are refused, not cut.
export const newPasswordSchema = z
  .string()
  .min(8, "passwordShort")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "passwordLong");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, "username")
  .refine((value) => !reservedUsernames.has(value), "usernameTaken");

export const displayNameSchema = z.string().trim().max(60, "displayName");

export const signUpSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "required"),
});

export const profileSchema = z.object({
  displayName: displayNameSchema.transform((value) => value || null),
  username: z.union([z.literal("").transform(() => null), usernameSchema]),
});

export const idListSchema = z.array(z.uuid()).max(200);

/** First message per field, ready to be translated. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    // A union reports its branch errors one level down.
    const nested = issue.code === "invalid_union" ? issue.errors.flat().at(-1)?.message : undefined;
    result[key] ??= nested ?? issue.message;
  }
  return result;
}
