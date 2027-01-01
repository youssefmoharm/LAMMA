import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, registerAndSkip, test } from "./support";

const cards = (page: Page) => page.getByRole("main").getByRole("article");

/** Adds a brand by its site, as a shopper does. */
async function follow(page: Page, locale: "ar" | "en", site: string) {
  await page.goto(`/${locale}/add/brand`);
  await page.locator('input[name="link"]').fill(`https://${site}/`);
  await page.locator('input[name="link"]').press("Enter");
  await page.locator('input[name="name"]').press("Enter");
  await expect(page).toHaveURL(new RegExp(`/${locale}/brand/`));
}

test.beforeEach(async ({ page }) => {
  const photo = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#d9dfd5" } }).jpeg().toBuffer();
  await page.route("https://cdn.shopify.com/**", (route) => route.fulfill({ contentType: "image/jpeg", body: photo }));
});

test("followed brands fill Home with their own products, for the side chosen", async ({ page }) => {
  await registerAndSkip(page);
  const site = `shopify-${crypto.randomUUID().slice(0, 8)}.example`;
  await follow(page, "en", site);
  await page.goto("/en/home");
  await page.getByRole("button", { name: "Men", exact: true }).click();
  const tee = page.getByRole("link", { name: /^Men's boxy tee/ });
  await expect(tee).toHaveAttribute("href", `https://${site}/products/men-1`);
  await expect(tee).toHaveAttribute("target", "_blank");
  await expect(page.getByText("Women's boxy tee")).toHaveCount(0);
  await expect(page.getByText("Plain socks")).toHaveCount(0);
  await expect(cards(page).first()).toContainText("749");

  await page.getByText("Show more").first().click();
  await expect(page.getByRole("link", { name: /^Knit m30/ })).toBeVisible();
  // The list below keeps its own length while this one grows.
  await page.goto("/en/home?n=48");
  await expect(page.getByRole("main").locator('a[href*="s=48"]')).toHaveAttribute("href", /[?&]n=48/);

  // The choice is part of the profile, so it is still there next time.
  await page.goto("/en/home");
  await expect(page.getByRole("button", { name: "Men", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(tee).toBeVisible();
  await page.getByRole("button", { name: "Women", exact: true }).click();
  await expect(page.getByText("Women's boxy tee")).toBeVisible();
  await expect(tee).toHaveCount(0);
});

test("a store's product is saved with its price, and stays marked", async ({ page }) => {
  await registerAndSkip(page);
  await follow(page, "en", `shopify-${crypto.randomUUID().slice(0, 8)}.example`);
  await page.goto("/en/home");
  await page.getByRole("button", { name: "Save Men's boxy tee" }).click();
  await expect(page.getByText("Saved to your LAMMA")).toBeVisible();
  await page.goto("/en/saved");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("749");
  await page.goto("/en/home");
  const save = page.getByRole("button", { name: "Save Men's boxy tee" });
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await save.click();
  await expect(page.getByText("Removed from Saved")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Put back where it was")).toBeVisible();
  await expect(save).toHaveAttribute("aria-pressed", "true");
});

test("a brand without a catalogue still leads to its site", async ({ page }) => {
  await registerAndSkip(page, "ar");
  const name = `quiet-${crypto.randomUUID().slice(0, 8)}`;
  await follow(page, "ar", `${name}.example`);
  await page.goto("/ar/home");
  await expect(page.getByText("البراندات دي مش بتتيح منتجاتها")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name }).last()).toHaveAttribute("href", `https://${name}.example/`);
});

test("stores can read what LAMMA asks for", async ({ request }) => {
  expect((await (await request.get("/agent-profile.json")).json()).ucp.capabilities).toHaveProperty(["dev.ucp.shopping.catalog.search"]);
});
