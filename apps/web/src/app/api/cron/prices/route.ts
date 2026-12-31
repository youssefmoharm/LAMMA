import { timingSafeEqual } from "node:crypto";
import { checkPrices } from "@/features/alerts/check-prices";
import { emailAlerts } from "@/features/alerts/email-alerts";
import { env } from "@/lib/env";

/** The most that Vercel's free plan allows. The work stops itself well before. */
export const maxDuration = 300;
const forPrices = 220_000;
const forEmails = 40_000;

function isScheduler(request: Request): boolean {
  if (!env.cronSecret) return false;
  const sent = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env.cronSecret}`);
  return sent.length === expected.length && timingSafeEqual(sent, expected);
}

/** Runs once a day, as vercel.json says. */
export async function GET(request: Request) {
  if (!isScheduler(request)) return new Response(null, { status: 401 });
  const prices = await checkPrices(Date.now() + forPrices);
  const emails = await emailAlerts(Date.now() + forEmails);
  const result = { ...prices, emails };
  console.info("Prices checked", result);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
