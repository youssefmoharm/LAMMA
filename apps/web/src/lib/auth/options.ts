import "server-only";
import type { BetterAuthOptions } from "better-auth";
import { getOAuthState } from "better-auth/api";
import { database } from "@/lib/database";
import { env } from "@/lib/env";
import { recordFailure } from "@/lib/failures/record";
import { sendEmail } from "@/lib/mail";
import { forgetUnconfirmed } from "./accounts";

const minute = 60;
const hour = 60 * minute;
const day = 24 * hour;

const timestamps = { createdAt: "created_at", updatedAt: "updated_at" };

/** How LAMMA uses Better Auth. Its tables are in the database's `accounts` schema. */
export const authOptions = {
  appName: "LAMMA",
  baseURL: env.siteUrl,
  secret: env.authSecret,
  telemetry: { enabled: false },
  database: { db: database, type: "postgres", schemaName: "accounts", transaction: true },
  advanced: {
    cookiePrefix: "lamma",
    database: { generateId: "uuid" },
    ipAddress: { disableIpTracking: true },
  },
  // Only Google's way back is open to the web. The rest is called by LAMMA's own
  // forms, which count tries in limits.ts.
  rateLimit: { enabled: false },
  onAPIError: { errorURL: new URL("/sign-in", env.siteUrl).toString() },
  logger: {
    level: "error",
    // The library's own messages can quote an email address or a whole database row.
    log: (_level, message, ...details) => {
      const error = details.find((detail) => detail instanceof Error);
      const { code, status } = (error ?? {}) as { code?: string; status?: unknown };
      console.error("Sign-in failed", { message, code });
      // The library also logs wrong passwords here. Those carry no error, or one meant for the visitor.
      // A way back from Google that LAMMA never started is no fault either, and anybody can open one.
      const isVisitors = (status !== undefined && status !== "INTERNAL_SERVER_ERROR") || code?.startsWith("state_");
      if (error && !isVisitors) {
        recordFailure({ place: "sign_in", route: null, error: `Sign-in failed (${code ?? error.name})` });
      }
    },
  },

  user: {
    modelName: "users",
    fields: { emailVerified: "email_verified", ...timestamps },
    additionalFields: { locale: { type: "string", required: true } },
  },
  session: {
    modelName: "sessions",
    fields: { userId: "user_id", expiresAt: "expires_at", ipAddress: "ip_address", userAgent: "user_agent", ...timestamps },
    // Counted from the last visit.
    expiresIn: 60 * day,
    updateAge: day,
    // A signed copy in the browser spares the database a question on every page.
    // It is also how long a device that was signed out elsewhere can keep going.
    cookieCache: { enabled: true, maxAge: 5 * minute },
  },
  account: {
    modelName: "logins",
    fields: {
      userId: "user_id",
      providerId: "provider_id",
      accountId: "account_id",
      accessToken: "access_token",
      refreshToken: "refresh_token",
      idToken: "id_token",
      accessTokenExpiresAt: "access_token_expires_at",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      ...timestamps,
    },
    updateAccountOnSignIn: false,
  },
  verification: {
    modelName: "codes",
    fields: { expiresAt: "expires_at", ...timestamps },
    storeIdentifier: "hashed",
  },
  databaseHooks: {
    account: {
      create: {
        // Google has said who this is. LAMMA asks it for nothing later, so its keys are not kept.
        before: async (login) => ({
          data: { ...login, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null },
        }),
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: true,
    // The page says the same thing either way. Only the owner of the address learns that it is taken.
    onExistingUserSignUp: ({ user }) => sendEmail("taken", user.email, "/sign-in"),
    sendResetPassword: ({ user, token }) => sendEmail("reset", user.email, `/reset-password?token=${token}`),
    resetPasswordTokenExpiresIn: hour,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendVerificationEmail: ({ user, token }) => sendEmail("confirm", user.email, `/confirm?token=${token}`),
    expiresIn: hour,
  },
  socialProviders: env.google
    ? {
        google: {
          ...env.google,
          prompt: "select_account",
          requireEmailVerification: true,
          // Runs before the account is looked up.
          mapProfileToUser: async (profile) => {
            if (profile.email_verified) await forgetUnconfirmed(profile.email);
            const { callbackURL } = (await getOAuthState()) ?? {};
            return { image: undefined, locale: callbackURL && new URL(callbackURL).pathname.startsWith("/en/") ? "en" : "ar" };
          },
        },
      }
    : {},
} satisfies BetterAuthOptions;
