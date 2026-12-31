import "server-only";
import type { Locale } from "@lamma/core/locales";
import { localName } from "@/features/catalogue";
import { productPath } from "@/lib/paths";
import { asViewer, call } from "@/lib/session";

export type PriceAlert = {
  id: string;
  isNew: boolean;
  title: string;
  photo: string | null;
  path: string;
  /** The brand, or the store when no brand is known. */
  from: string;
  before: number;
  now: number;
  currency: string;
  readAt: Date;
  /** The store's price by now, when it has changed since. */
  later: number | null;
};

export async function getAlerts(locale: Locale): Promise<PriceAlert[]> {
  return (await call("my_alerts", {})).map((row) => {
    const brand = row.brand_name ? localName({ name: row.brand_name, name_ar: row.brand_name_ar }, locale) : null;
    return {
      id: row.id,
      isNew: row.is_new,
      title: row.title,
      photo: row.photo,
      path: productPath({ id: row.product_id, title: row.title, isPersonal: row.is_personal, brand: { slug: row.brand_slug } }),
      from: brand ?? row.merchant_name,
      before: row.old_price,
      now: row.new_price,
      currency: row.currency_code,
      readAt: row.read_from_store_at,
      later: row.later_price,
    };
  });
}

export async function wantsPriceAlerts(): Promise<boolean> {
  const row = await asViewer((db) => db.selectFrom("user_preferences").select("notify_price_changes").executeTakeFirst());
  return row?.notify_price_changes ?? false;
}
