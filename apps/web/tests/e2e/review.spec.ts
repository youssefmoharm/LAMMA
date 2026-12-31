import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import { expect, registerAndSkip, signIn, test } from "./support";

const cards = (page: Page) => page.getByRole("main").getByRole("article");

/** The local administrator, in a browser of their own. */
async function asStaff(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": "10.9.9.9" } })).newPage();
  await page.goto("/en/sign-in");
  await signIn(page, "admin@lamma.test", "local-admin-only");
  await expect(page).toHaveURL("/en/home");
  return page;
}

async function addBrand(page: Page, site: string) {
  await page.goto("/en/add/brand");
  await page.locator('input[name="link"]').fill(`https://${site}/`);
  await page.locator('input[name="link"]').press("Enter");
  await page.locator('input[name="name"]').press("Enter");
  await expect(page).toHaveURL(/\/en\/brand\//);
  return new URL(page.url()).pathname.split("/").at(-1)!;
}

async function addProduct(page: Page, { url, title, price }: { url: string; title: string; price: string }) {
  await page.goto("/en/admin/products/new");
  await page.getByLabel("Product link").fill(url);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Store name").fill("Test Store");
  await page.getByLabel("Current price").fill(price);
  await page.getByLabel("Availability").selectOption("in_stock");
  await page.getByLabel(/I checked the price and stock/).check();
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/saved=1/);
}

test("a brand a shopper added fills Discover for everybody once staff verify it", async ({ page, browser }) => {
  test.slow();
  const photo = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#d9dfd5" } }).jpeg().toBuffer();
  await registerAndSkip(page);
  const site = `shopify-${crypto.randomUUID().slice(0, 8)}.example`;
  const slug = await addBrand(page, site);

  const visitor = await (await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": `10.8.${Date.now() % 250}.1` } })).newPage();
  await visitor.route("https://cdn.shopify.com/**", (route) => route.fulfill({ contentType: "image/jpeg", body: photo }));
  await visitor.goto(`/en/discover?brand=${slug}`);
  await expect(visitor.getByText("Nothing matches these filters")).toBeVisible();

  const staff = await asStaff(browser);
  await staff.goto("/en/admin/review");
  const row = staff.getByRole("listitem").filter({ hasText: site });
  await expect(row).toContainText("Its products show up in Discover by themselves.");
  await expect(row).toContainText("1 follower");
  await row.getByRole("button", { name: /^Verify/ }).click();
  await expect(row).toHaveCount(0);

  await visitor.goto(`/en/discover?brand=${slug}`);
  await expect(visitor.getByRole("heading", { name: "In the brands' own stores right now" })).toBeVisible();
  await expect(cards(visitor)).toHaveCount(24);
  await expect(cards(visitor).first()).toContainText("749");
  await visitor.getByText("Show more").click();
  await expect(cards(visitor)).toHaveCount(48);

  // Side, price and an Arabic word for something listed in English.
  await visitor.goto(`/en/discover?brand=${slug}&category=women`);
  await expect(visitor.getByText("Women's boxy tee")).toBeVisible();
  await expect(visitor.getByText("Men's boxy tee", { exact: true })).toHaveCount(0);
  await visitor.goto(`/ar/discover?brand=${slug}&q=${encodeURIComponent("تيشيرت رجالي")}`);
  await expect(cards(visitor)).toHaveCount(1);
  await expect(cards(visitor)).toContainText("Men's boxy tee");
  await visitor.goto(`/en/discover?brand=${slug}&max=700`);
  await expect(visitor.getByText("Nothing matches these filters")).toBeVisible();

  await visitor.goto(`/en/brand/${slug}`);
  await expect(visitor.getByText("Verified", { exact: false }).first()).toBeVisible();
  await staff.goto(`/en/admin/brands?q=${encodeURIComponent(site.split(".")[0]!)}`);
  await staff.getByRole("link", { name: /^Edit/ }).click();
  await expect(staff.getByText(/^Verified, .* by .*admin@lamma\.test/)).toBeVisible();
});

test("one product behind two links is found, and one of them stays", async ({ browser }) => {
  test.slow();
  const staff = await asStaff(browser);
  const id = crypto.randomUUID().slice(0, 8);
  await addProduct(staff, { url: `https://${id}.example/products/coat`, title: `Coat ${id}`, price: "900" });
  await addProduct(staff, { url: `https://${id}.example/collections/new/products/coat?variant=2`, title: `The coat ${id}`, price: "900" });
  await staff.goto("/en/admin/review");
  const pair = staff.getByRole("listitem").filter({ hasText: `The coat ${id}` });
  await expect(pair).toContainText("Two links to the same page");
  await pair.getByRole("button", { name: `Keep Coat ${id} and archive the other` }).click();
  await expect(pair).toHaveCount(0);
  await staff.goto(`/en/admin/products?q=${id}`);
  await expect(staff.getByRole("row").filter({ hasText: `The coat ${id}` })).toContainText("Archived");
  await expect(staff.getByRole("row").filter({ hasText: "Published" })).toHaveCount(1);
});

test("shoppers cannot open the review page", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/admin/review");
  await expect(page.getByRole("heading", { name: "This page isn't here" })).toBeVisible();
});
