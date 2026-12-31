import AxeBuilder from "@axe-core/playwright";
import { expect, signIn, test } from "./support";

// The account comes from database/seed.sql and exists on local databases only.
test.beforeEach(async ({ page }) => {
  await page.goto("/en/sign-in");
  await signIn(page, "admin@lamma.test", "local-admin-only");
  await expect(page).toHaveURL("/en/home");
});

test("add a brand and a product, publish them, then archive them", async ({ page }) => {
  test.slow();
  const id = crypto.randomUUID().slice(0, 8);
  const brand = `Test Brand ${id}`;
  const title = `Test Jacket ${id}`;
  await page.goto("/en/admin/brands/new");
  await page.getByLabel("Name", { exact: true }).fill(brand);
  await page.getByLabel("Official website").fill("http://localhost/");
  await page.getByLabel("Streetwear").check();
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter a full public link")).toBeVisible();
  // Nothing typed or ticked is lost when something needs correcting.
  await expect(page.getByLabel("Streetwear")).toBeChecked();
  await expect(page.getByLabel("Status")).toHaveValue("published");
  await page.getByLabel("Official website").fill(`https://www.${id}.example/`);
  await page.getByLabel("Logo").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/brands\?saved=1/);

  await page.goto("/en/admin/products/new");
  await page.getByLabel("Product link").fill(`https://${id}.example/jacket?utm_source=test`);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Brand", { exact: true }).selectOption({ label: brand });
  await page.getByLabel("Store name").fill("Test Store");
  await page.getByLabel("Current price").fill("1999");
  await page.getByLabel("Availability").selectOption("in_stock");
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Check the price and stock on the store's page")).toBeVisible();
  await page.getByLabel(/I checked the price and stock/).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/products\?saved=1/);

  await page.goto(`/en/brand/test-brand-${id}`);
  const main = page.getByRole("main");
  await expect(main.locator('img[src^="/photo/logo-"]')).toBeVisible();
  await main.getByRole("link", { name: title }).click();
  await expect(main).toContainText("EGP 1,999");
  await expect(main).toContainText("Test Store");

  await page.goto("/en/admin/products/new");
  await page.getByLabel("Product link").fill(`http://${id}.example/jacket/`);
  await page.getByLabel("Title").fill("Same again");
  await page.getByLabel("Store name").fill("Test Store");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("This one already exists on LAMMA.")).toBeVisible();

  for (const [section, name] of [["products", title], ["brands", brand]] as const) {
    await page.goto(`/en/admin/${section}?q=${encodeURIComponent(name)}`);
    await page.getByRole("link", { name: `Edit: ${name}` }).click();
    // The list has a Status menu of its own, so wait for the form.
    await expect(page.getByRole("heading", { level: 1, name: /^Edit/ })).toBeVisible();
    await page.getByLabel("Status").selectOption("archived");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/saved=1/);
  }
  await page.goto(`/en/brand/test-brand-${id}`);
  await expect(page.getByRole("heading", { name: "This page isn't here" })).toBeVisible();
});

test("staff find a brand however its Arabic name is spelled", async ({ page }) => {
  const id = crypto.randomUUID().slice(0, 8);
  await page.goto("/en/admin/brands/new");
  await page.getByLabel("Name", { exact: true }).fill(`أزياء القاهرة ${id}`);
  await page.getByLabel("Address").fill(`cairo-${id}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/saved=1/);
  await page.goto(`/en/admin/brands?q=${encodeURIComponent(`ازياء القاهره ${id}`)}`);
  await expect(page.getByRole("row").filter({ hasText: id })).toHaveCount(1);
});

test("the last administrator cannot be removed", async ({ page }) => {
  await page.goto("/en/admin/staff");
  await page.getByRole("button", { name: "Remove Administrator from admin@lamma.test" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove role" }).click();
  await expect(page.getByText("LAMMA needs at least one administrator.")).toBeVisible();
});

test("admin pages are accessible and fit the screen", async ({ page }) => {
  test.slow();
  for (const locale of ["en", "ar"]) {
    for (const path of ["", "/brands", "/brands/new", "/products", "/products/new", "/categories", "/reports", "/links", "/failures", "/staff"]) {
      await page.goto(`/${locale}/admin${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${locale}${path}`).toBeLessThanOrEqual(0);
      // The title follows a moment after a page opened from another one.
      await expect(page).toHaveTitle(/./);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${locale}${path} ${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
    }
  }
});
