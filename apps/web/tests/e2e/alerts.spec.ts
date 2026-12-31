import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import pg from "pg";
import { expect, registerAndSkip, test } from "./support";

/**
 * Records a price as the daily job does. Running the whole job here would also
 * visit the shops of every other test, one page at a time.
 */
async function storeSays(productId: string, price: number) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgresql://lamma_app:local-only@127.0.0.1:54322/lamma" });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("set local role lamma_keeper");
    await client.query("select public.keeper_record_price($1, $2, null, 'EGP', 'in_stock')", [productId, price]);
    await client.query("commit");
  } finally {
    await client.end();
  }
}

/** Saves the invented shop's skirt, which costs EGP 1,450, and returns its id. */
async function saveSkirt(page: Page, locale: "ar" | "en"): Promise<string> {
  await page.goto(`/${locale}/add`);
  await page.locator('input[name="link"]').fill(`https://clear.example/alert-${crypto.randomUUID()}`);
  await page.getByRole("button", { name: locale === "en" ? "Just this product" : "أضف المنتج ده بس" }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/product/`));
  return new URL(page.url()).pathname.split("/").at(-1)!;
}

test("a price drop shows in the header, then on the alerts page, then as seen", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/alerts");
  await expect(page.getByRole("heading", { name: "No alerts yet" })).toBeVisible();
  const id = await saveSkirt(page, "en");
  await storeSays(id, 1400);
  await page.goto("/en/home");
  await expect(page.getByRole("link", { name: "Alerts", exact: true })).toBeVisible();

  await storeSays(id, 1000);
  await page.reload();
  await page.getByRole("link", { name: "1 new alert" }).click();
  await expect(page).toHaveURL("/en/alerts");
  const alert = page.getByRole("main").getByRole("article");
  await expect(alert).toHaveCount(1);
  await expect(alert).toContainText("EGP 1,000");
  await expect(alert).toContainText("EGP 1,450");
  await expect(alert).toContainText(/31%.? less/);
  await expect(alert).toContainText("New");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Leaving within the app keeps the header, which must know that they were opened.
  await alert.getByRole("link").click();
  await expect(page.getByRole("main")).toContainText("EGP 1,000");
  await expect(page.getByRole("link", { name: "Alerts", exact: true })).toBeVisible();

  await storeSays(id, 1300);
  await page.goto("/en/alerts");
  await expect(alert).not.toContainText("New");
  await expect(alert).toContainText("The price has changed since");
  await expect(alert).toContainText("EGP 1,300");
});

test("alerts can be turned off, and an unsaved product takes its alert along", async ({ page }) => {
  await registerAndSkip(page, "ar");
  const id = await saveSkirt(page, "ar");
  await storeSays(id, 1000);
  await page.goto("/ar/alerts");
  const alert = page.getByRole("main").getByRole("article");
  await expect(alert).toContainText(/نزل .?31/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto("/ar/settings");
  await page.getByLabel("نزول سعر منتج محفوظ").uncheck();
  await page.getByRole("button", { name: "حفظ الإشعارات" }).click();
  await expect(page.getByText("اتحفظ", { exact: true })).toBeVisible();
  await storeSays(id, 700);
  await page.goto("/ar/alerts");
  await expect(page.getByText("تنبيهات نزول السعر مقفولة عندك.")).toBeVisible();
  await expect(alert).toHaveCount(1);

  await alert.getByRole("link").click();
  await page.getByRole("main").getByRole("button", { name: /^حفظ/, pressed: true }).first().click();
  await expect(page.getByText("اتشال من المحفوظات")).toBeVisible();
  await page.goto("/ar/alerts");
  await expect(page.getByRole("heading", { name: "لسه مفيش تنبيهات" })).toBeVisible();
});

test("only the scheduler can start the daily job", async ({ request }) => {
  expect((await request.get("/api/cron/prices")).status()).toBe(401);
  expect((await request.get("/api/cron/prices", { headers: { Authorization: "Bearer guess" } })).status()).toBe(401);
});
