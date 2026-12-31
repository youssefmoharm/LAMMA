import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, registerAndSkip, signIn, test } from "./support";

// The shops are invented and answered by tests/support/fake-stores.mjs.
const cards = (page: Page) => page.getByRole("main").getByRole("article");
const unique = () => crypto.randomUUID().slice(0, 8);

async function paste(page: Page, link: string) {
  await page.goto("/en/add");
  await page.getByLabel("Link", { exact: true }).fill(link);
  await page.getByRole("button", { name: "Just this product" }).click();
}
/** Opens the details of what was just saved. */
async function correct(page: Page) {
  await expect(page.getByText("Saved to your LAMMA.")).toBeVisible();
  await page.getByRole("link", { name: "Correct the details" }).click();
  await expect(page.getByRole("heading", { name: "Correct the details" })).toBeVisible();
}
const loaded = (page: Page, selector: string) =>
  expect.poll(() => page.locator(selector).first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

test("paste a link and it is saved, then correct, remove and undo", async ({ page }) => {
  test.slow();
  await registerAndSkip(page);
  const link = `https://www.clear.example/skirt-${unique()}?utm_source=ig`;
  await paste(page, `Look at this ${link}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pleated linen skirt");
  await correct(page);
  await expect(page.getByLabel("Product name")).toHaveValue("Pleated linen skirt");
  await expect(page.getByLabel("Brand", { exact: true })).toHaveValue("Sample Linen");
  await expect(page.getByLabel("Price", { exact: true })).toHaveValue("1450");
  await expect(page.getByLabel("Currency")).toHaveValue("EGP");
  await loaded(page, 'main img[src*="/photo/found-"]');

  await page.getByRole("radio", { name: "Photo 2 of 2" }).check();
  await page.getByLabel("Use another photo by link").fill("https://clear.example/fake.jpg");
  await page.getByRole("button", { name: "Use", exact: true }).click();
  await expect(page.getByText("We couldn't get a photo from that link.")).toBeVisible();
  await page.getByLabel("Use another photo by link").fill("https://images.example/silk-scarf.jpg");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("radio", { name: "Photo 3 of 3" })).toBeChecked();

  await page.getByLabel("Product name").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Fill in this field.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Photo 3 of 3" })).toBeChecked();
  await page.getByLabel("Product name").fill("My linen skirt");
  await page.getByLabel("Category").selectOption({ label: "Women's Fashion" });
  await page.getByRole("button", { name: "Save changes" }).click();

  const main = page.getByRole("main");
  await expect(main.getByText("Saved to your LAMMA.")).toBeVisible();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("My linen skirt");
  await expect(main).toContainText("EGP 1,450");
  await expect(main).toContainText("The price when you added it");
  await expect(main).toContainText("Only you see them");
  await expect(main.getByRole("link", { name: "Sample Linen", exact: true }).first()).toBeVisible();
  await expect(main.getByRole("link", { name: "Visit original store" })).toHaveAttribute("href", link);
  await loaded(page, 'main img[src*="/photo/saved-"]');

  await main.getByRole("link", { name: "Correct the details" }).click();
  await expect(page.getByLabel("Product name")).toHaveValue("My linen skirt");
  await expect(page.getByRole("radio", { name: "Photo 3 of 3" })).toBeChecked();
  await page.getByLabel("Price", { exact: true }).fill("1300");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(main).toContainText("EGP 1,300");

  await page.goto("/en/saved?q=skirt");
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Save My linen skirt", exact: true }).click();
  await expect(cards(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cards(page)).toContainText("My linen skirt");
  await expect(cards(page)).toContainText("EGP 1,300");

  await paste(page, link.replace("www.", "").replace("ig", "tiktok"));
  await expect(page.getByText("You already added this one.")).toBeVisible();
});

test("a store that refuses, a social post and a short link each get an honest answer", async ({ page }) => {
  await registerAndSkip(page);
  await paste(page, `https://blocked.example/${unique()}`);
  await expect(page.getByText("didn't let us read this page")).toBeVisible();
  await expect(page.getByLabel("Product name")).toHaveValue("");
  await page.getByLabel("Product name").fill("Typed by hand");
  await page.getByRole("button", { name: "Save to your LAMMA" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Typed by hand");
  await expect(page.getByRole("main")).toContainText("See price at the store");
  await expect(page.getByRole("main")).toContainText("No photo available");

  await paste(page, `https://www.instagram.com/p/${unique()}/`);
  await expect(page.getByText("LAMMA doesn't read posts on")).toBeVisible();
  await paste(page, `https://clear.example/private/${unique()}`);
  await expect(page.getByText("asks tools like ours not to read this page")).toBeVisible();
  await paste(page, `https://short.example/${unique()}`);
  await correct(page);
  await expect(page.getByLabel("Product name")).toHaveValue("Pleated linen skirt");
  await expect(page.getByRole("link", { name: "Open the store page" })).toHaveAttribute("href", /^https:\/\/clear\.example\//);

  for (const bad of ["http://127.0.0.1/admin", "http://localhost:54321", "file:///etc/passwd", "some words"]) {
    await paste(page, bad);
    await expect(page.getByText("That doesn't look like a web link.")).toBeVisible();
  }
  await paste(page, "https://sole.example/court-sneaker?fbclid=1");
  await expect(page.getByText("This one is already on LAMMA.")).toBeVisible();
});

test("details, links and photos belong to the person who added them", async ({ page, browser }) => {
  await registerAndSkip(page);
  await paste(page, `https://clear.example/${unique()}`);
  await correct(page);
  const review = page.url();
  const found = await page.locator('main img[src*="/photo/found-"]').first().getAttribute("src");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/product\//);
  const product = page.url();
  const saved = await page.locator('main img[src*="/photo/saved-"]').getAttribute("src");
  expect((await page.request.get(saved!)).headers()["cache-control"]).toBe("private, no-cache");

  const other = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await registerAndSkip(other);
  for (const address of [review, product]) {
    await other.goto(address);
    await expect(other.getByRole("heading", { name: "This page isn't here" })).toBeVisible();
  }
  for (const photo of [found!, saved!, "/photo/https%3A%2F%2Fclear.example?w=480", saved!.replace("w=800", "w=801")]) {
    expect((await other.request.get(photo)).status(), photo).toBe(404);
  }
});

test("a link shared from another app is added, also after signing in", async ({ page }) => {
  const { email } = await registerAndSkip(page);
  const share = () => `/en/add?title=Skirt&text=${encodeURIComponent(`Look! https://clear.example/shared-${unique()}`)}`;
  await page.goto(share());
  await page.getByRole("button", { name: "Just this product" }).click();
  await expect(page.getByText("Saved to your LAMMA.")).toBeVisible();
  // Going back does not add it again.
  await page.goBack();
  await expect(page).toHaveURL("/en/home");

  await page.context().clearCookies();
  await page.goto(share());
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await signIn(page, email);
  await page.getByRole("button", { name: "Just this product" }).click();
  await expect(page.getByText("Saved to your LAMMA.")).toBeVisible();
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.share_target).toMatchObject({ action: "/add", method: "GET", params: { text: "text", url: "url" } });
});

test("any page of a shop brings the whole brand, and then its products need no question", async ({ page }) => {
  await registerAndSkip(page);
  const shop = `named-${unique()}.example`;
  const share = (path: string) => page.goto(`/en/add?text=${encodeURIComponent(`https://${shop}/${path}?fbclid=abc`)}`);
  await share("collections/summer");
  await page.getByRole("button", { name: "The whole brand" }).click();
  await expect(page.getByText("Added to your brands.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Named Shop" })).toBeVisible();
  await share("item");
  await expect(page.getByText("Saved to your LAMMA.")).toBeVisible();

  await page.goto("/en/add");
  await page.getByLabel("Link", { exact: true }).fill("https://www.facebook.com/somebrand/posts/1");
  await page.getByRole("button", { name: "The whole brand" }).click();
  await expect(page.getByText("Many sellers share this site")).toBeVisible();
  await page.getByLabel("Link", { exact: true }).fill("https://blocked.example/dress");
  await page.getByRole("button", { name: "The whole brand" }).click();
  await expect(page.getByLabel("Brand name")).toHaveValue("blocked");
});

test("another website cannot add anything without a press", async ({ page }) => {
  await registerAndSkip(page);
  const link = `https://clear.example/${unique()}`;
  await page.route("https://elsewhere.example/", (route) =>
    route.fulfill({ contentType: "text/html", body: `<a href="http://localhost:3000/add?url=${encodeURIComponent(link)}">Win a prize</a>` }));
  await page.goto("https://elsewhere.example/");
  await page.getByRole("link", { name: "Win a prize" }).click();
  await expect(page.getByLabel(/^(?:Link|اللينك)$/)).toHaveValue(link);
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(/\/add\?url=/);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("main").locator('button[value="product"]').click();
  await expect(page).toHaveURL(/\/product\//);
});

test("the button for the bookmarks bar carries the page's address", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones use the share sheet");
  await registerAndSkip(page);
  await page.goto("/en/add");
  const script = await page.getByText("Add to LAMMA", { exact: true }).and(page.locator("a")).getAttribute("href");
  const link = `https://clear.example/${unique()}?size=m&color=red`;
  await page.route("https://clear.example/**", (route) => route.fulfill({ contentType: "text/html", body: "A shop" }));
  await page.goto(link);
  await page.evaluate(script!.replace("javascript:", ""));
  await expect(page.getByLabel(/^(?:Link|اللينك)$/)).toHaveValue(link);
});

test("paste and add takes the link from the clipboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await registerAndSkip(page);
  await page.goto("/en/add");
  await page.evaluate((link) => navigator.clipboard.writeText(link), `https://clear.example/${unique()}`);
  await page.getByRole("button", { name: "Paste the link" }).click();
  await page.getByRole("button", { name: "Just this product" }).click();
  await expect(page.getByText("Saved to your LAMMA.")).toBeVisible();
});

test("a brand is followed from its front page, from a product, or from a page of products", async ({ page }) => {
  await registerAndSkip(page);
  const shop = `named-${unique()}.example`;
  await paste(page, `https://${shop}/item`);
  await expect(page.getByText("Saved to your LAMMA.")).toBeVisible();
  await page.getByRole("button", { name: `Follow \u2068${shop}\u2069` }).click();
  await expect(page.getByText("Added to your brands.")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Named Shop");
  await page.goto("/en/saved");
  await cards(page).getByRole("link").first().click();
  await expect(page.getByRole("link", { name: "Correct the details" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Follow/ })).toHaveCount(0);

  const second = `named-${unique()}.example`;
  await paste(page, `${second}/en/?utm_source=ig`);
  await expect(page.getByText("Added to your brands.")).toBeVisible();
  await expect(page.getByRole("main")).toContainText(second);

  const third = `named-${unique()}.example`;
  await paste(page, `https://${third}/collections/all`);
  await expect(page.getByText("doesn't look like a product")).toBeVisible();
  await page.getByRole("button", { name: /^Follow/ }).click();
  await expect(page.getByRole("main")).toContainText(third);
});

test("add a brand that nobody else sees, then have staff show it to everyone", async ({ page, browser }) => {
  test.slow();
  const name = `brand${unique()}`;
  await registerAndSkip(page);
  await page.goto("/en/add/brand");
  const field = page.getByLabel("The brand's website");
  await field.fill("instagram.com/somebrand");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Many sellers share this site")).toBeVisible();
  await field.fill(`www.${name}.example/about`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Brand name")).toHaveValue(name);
  await page.getByRole("button", { name: "Add the brand" }).click();
  await expect(page.getByText("Added to your brands.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.goto("/en/brands");
  await expect(page.getByRole("button", { name: `Follow ${name}` })).toHaveAttribute("aria-pressed", "true");

  const someone = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await registerAndSkip(someone);
  await someone.goto(`/en/discover/brands?q=${name}`);
  await expect(someone.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(someone.getByRole("button", { name: `Follow ${name}` })).toHaveCount(0);
  await someone.goto(`/en/brand/${name}-example`);
  await expect(someone.getByRole("heading", { name: "This page isn't here" })).toBeVisible();

  const staff = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await staff.goto("/en/sign-in");
  await signIn(staff, "admin@lamma.test", "local-admin-only");
  await expect(staff).toHaveURL("/en/home");
  await staff.goto(`/en/admin/brands?status=published&q=${name}`);
  await expect(staff.getByText("Followers only")).toBeVisible();
  await staff.getByRole("link", { name: `Edit: ${name}` }).click();
  await expect(staff.getByRole("heading", { level: 1, name: /^Edit/ })).toBeVisible();
  await staff.getByLabel("Show it to everyone").check();
  await staff.getByRole("button", { name: "Save", exact: true }).click();
  await expect(staff).toHaveURL(/saved=1/);

  await someone.goto(`/en/discover/brands?q=${name}`);
  await expect(someone.getByRole("main")).toContainText(name);

  // Adding a brand again follows it again.
  await page.goto("/en/brands");
  await page.getByRole("button", { name: `Follow ${name}` }).click();
  await expect(page.getByRole("button", { name: `Follow ${name}` })).toHaveAttribute("aria-pressed", "false");
  await page.goto("/en/add/brand");
  await field.fill(`shop.${name}.example`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Added to your brands.")).toBeVisible();

  await page.getByRole("button", { name: "Report a problem" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByText("Fill in this field.")).toBeVisible();
  await dialog.getByLabel("The details are wrong").check();
  await dialog.getByLabel("Anything to add?").fill("The name is misspelled");
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(dialog.getByText("Our team will look at it.")).toBeVisible();

  await staff.goto("/en/admin/reports");
  await expect(staff.getByRole("row").filter({ hasText: name })).toContainText("The name is misspelled");
  await staff.getByRole("button", { name: `Close the report about ${name}` }).click();
  await expect(staff.getByRole("row").filter({ hasText: name })).toHaveCount(0);
  // Out of the shared lists again, so that other tests keep their catalogue.
  await staff.goto(`/en/admin/brands?q=${name}`);
  await staff.getByRole("link", { name: `Edit: ${name}` }).click();
  await expect(staff.getByRole("heading", { level: 1, name: /^Edit/ })).toBeVisible();
  await staff.getByLabel("Status").selectOption("archived");
  await staff.getByRole("button", { name: "Save", exact: true }).click();
  await expect(staff).toHaveURL(/saved=1/);
});

test("staff turn a shopper's link into a product for everyone", async ({ page, browser }) => {
  test.slow();
  const path = `clear.example/${unique()}`;
  await registerAndSkip(page);
  await paste(page, `https://${path}`);
  await correct(page);
  await page.getByLabel("Product name").fill("Shopper's own words");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/product\//);

  const staff = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await staff.goto("/en/sign-in");
  await signIn(staff, "admin@lamma.test", "local-admin-only");
  await expect(staff).toHaveURL("/en/home");
  await staff.goto(`/en/admin/products?q=${encodeURIComponent(path)}`);
  await staff.getByRole("link", { name: `Edit: https://${path}` }).click();
  await expect(staff.getByText("nobody has checked them")).toBeVisible();
  await expect(staff.getByLabel("Current price")).toHaveValue("1450");
  await staff.getByLabel("Title").fill(`Checked skirt ${path.slice(-8)}`);
  await staff.getByLabel("Store name").fill("Clear Shop");
  await staff.getByLabel("Status").selectOption("published");
  await staff.getByRole("button", { name: "Save", exact: true }).click();
  await expect(staff.getByText("Check the price and stock on the store's page")).toBeVisible();
  await staff.getByLabel(/I checked the price and stock/).check();
  await staff.getByRole("button", { name: "Save", exact: true }).click();
  await expect(staff).toHaveURL(/saved=1/);

  await page.reload();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toContainText("Checked skirt");
  await expect(main).toContainText("Price checked");
  await expect(main).toContainText("Clear Shop");
  // Out of the shared lists again, so that other tests keep their catalogue.
  await staff.goto(`/en/admin/products?q=${encodeURIComponent(path)}`);
  await staff.getByRole("link", { name: /^Edit: Checked skirt/ }).click();
  await expect(staff.getByRole("heading", { level: 1, name: /^Edit/ })).toBeVisible();
  await staff.getByLabel("Status").selectOption("archived");
  await staff.getByRole("button", { name: "Save", exact: true }).click();
  await expect(staff).toHaveURL(/saved=1/);
});

for (const locale of ["en", "ar"] as const) {
  test(`${locale}: reviewing and reading back is accessible and fits the screen`, async ({ page }) => {
    test.slow();
    await registerAndSkip(page, locale, locale === "ar" ? "نور" : "Nour");
    const sound = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const size = page.viewportSize()!;
      for (const width of [320, size.width]) {
        await page.setViewportSize({ ...size, width });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), page.url()).toBeLessThanOrEqual(0);
      }
      // The title follows a moment after a page opened from another one.
      await expect(page).toHaveTitle(/./);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
    };
    for (const link of [`https://clear.example/${unique()}`, `https://blocked.example/${unique()}`]) {
      await page.goto(`/${locale}/add?link=${encodeURIComponent(link)}`);
      await sound();
      await page.getByRole("main").locator('button[value="product"]').click();
      await expect(page).toHaveURL(/\/(?:product\/[0-9a-f-]{36}\?from=added|add\/[0-9a-f-]{36})$/);
      await sound();
    }
    await page.locator('input[name="title"]').fill(locale === "ar" ? "جيبة كتان" : "Linen skirt");
    await page.getByRole("main").locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/product\//);
    await sound();
    await page.goto(`/${locale}/saved`);
    await expect(cards(page)).toHaveCount(2);
    await sound();
  });
}
