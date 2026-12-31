import "server-only";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, isAPIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { z } from "zod";
import { markConfirmed } from "./accounts";
import { authOptions } from "./options";

/** Signs somebody in without a password. The web cannot reach it: whoever calls it has checked who this is. */
const startSession = {
  id: "start-session",
  endpoints: {
    startSession: createAuthEndpoint.serverOnly({ method: "POST", body: z.object({ userId: z.uuid() }) }, async (ctx) => {
      const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
      const session = user && (await ctx.context.internalAdapter.createSession(user.id));
      if (!session) throw new APIError("UNAUTHORIZED");
      await setSessionCookie(ctx, { session, user });
      return ctx.json(null);
    }),
  },
} satisfies BetterAuthPlugin;

export const auth = betterAuth({
  ...authOptions,
  emailAndPassword: { ...authOptions.emailAndPassword, onPasswordReset: ({ user }) => finishReset(user.id) },
  // nextCookies hands the library's cookies to Next.js, so it has to come last.
  plugins: [startSession, nextCookies()],
});

/** Only the owner of the mailbox can open a reset link, so it confirms the address too. */
async function finishReset(userId: string): Promise<void> {
  await markConfirmed(userId);
  await auth.api.startSession({ body: { userId }, headers: await headers() });
}

/** Returns the library's reason for saying no, or null. Anything that broke is thrown on. */
export async function refusal(work: Promise<unknown>): Promise<string | null> {
  try {
    await work;
    return null;
  } catch (error) {
    if (!isAPIError(error) || error.statusCode >= 500) throw error;
    return error.body?.code ?? "UNKNOWN";
  }
}

/** How long after signing in somebody without a password still counts as having just proved who they are. */
const recent = 10 * 60_000;

/**
 * Who is signed in and how they can prove it, for a step that cannot be undone.
 * Asks the database, because a device signed out elsewhere keeps its cookie for
 * a few minutes.
 */
export async function getProof() {
  const request = { headers: await headers() };
  const session = await auth.api.getSession({ ...request, query: { disableCookieCache: true } });
  if (!session) return null;
  const logins = await auth.api.listUserAccounts(request);
  return {
    user: session.user,
    hasPassword: logins.some((login) => login.providerId === "credential"),
    justSignedIn: Date.now() - session.session.createdAt.getTime() < recent,
  };
}

/** Whether a reset link still works, before asking for a password. Looking does not use it up. */
export async function canReset(token: string): Promise<boolean> {
  const { internalAdapter } = await auth.$context;
  const code = await internalAdapter.findVerificationValue(`reset-password:${token}`);
  return Boolean(code && code.expiresAt > new Date());
}
