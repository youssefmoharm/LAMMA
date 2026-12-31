import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See apps/web/.env.example.`);
  return value;
}

/** Settings and secrets, read on the server only. */
export const env = {
  /** The app's own login. The database owner's address never belongs here. */
  databaseUrl: required("DATABASE_URL"),
  authSecret: required("AUTH_SECRET"),
  smtpUrl: required("SMTP_URL"),
  mailFrom: required("MAIL_FROM"),
  siteUrl: required("NEXT_PUBLIC_SITE_URL"),
  /** Vercel sends this with each scheduled request. Without it, nothing scheduled runs. */
  cronSecret: process.env.CRON_SECRET || null,
  /** "Continue with Google" shows only when both are set. */
  google:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
      : null,
};

if (env.authSecret.length < 32) throw new Error("AUTH_SECRET must be at least 32 random characters.");
