import "server-only";
import type { Locale } from "@lamma/core/locales";
import { getTranslations } from "next-intl/server";
import { callAsKeeper } from "@/lib/database";
import { formatPrice } from "@/lib/format";
import { canSendEmail, sendPriceAlerts } from "@/lib/mail";

/** Leaves room for sign-up emails under a small sender's daily limit. */
const mostPeople = 100;

/** One email for each person with alerts they have not seen. Does nothing while the sender does not work. Returns how many went out. */
export async function emailAlerts(deadline: number): Promise<number> {
  if (!(await canSendEmail())) return 0;
  const people = Map.groupBy(await callAsKeeper("keeper_unsent_alerts", { p_people: mostPeople }), (alert) => alert.user_id);
  let sent = 0;
  for (const alerts of people.values()) {
    const [{ email, locale: stored } = { email: "", locale: "" }] = alerts;
    if (Date.now() > deadline) break;
    const locale: Locale = stored === "en" ? "en" : "ar";
    const t = await getTranslations({ locale, namespace: "emails.prices" });
    const price = (amount: number, currency: string) => `\u2068${formatPrice(amount, currency, locale)}\u2069`;
    const items = alerts.map((alert) => ({
      title: alert.title,
      text: t("item", { before: price(alert.old_price, alert.currency_code), now: price(alert.new_price, alert.currency_code) }),
    }));
    if (!(await sendPriceAlerts(email, locale, items))) continue;
    await callAsKeeper("keeper_alerts_emailed", { p_ids: alerts.map((alert) => alert.alert_id) });
    sent += 1;
  }
  return sent;
}
