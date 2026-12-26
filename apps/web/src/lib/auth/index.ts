import "server-only";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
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

/** Whether a reset link still works, before asking for a password. Looking does not use it up. */
export async function canReset(token: string): Promise<boolean> {
  const { internalAdapter } = await auth.$context;
  const code = await internalAdapter.findVerificationValue(`reset-password:${token}`);
  return Boolean(code && code.expiresAt > new Date());
}
