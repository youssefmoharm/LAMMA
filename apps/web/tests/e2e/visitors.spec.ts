import type { Page } from "@playwright/test";
import { expect, newEmail, password, readMail, registerAndSkip, test } from "./support";

const missingId = "00000000-0000-4000-8000-000000000000";
const attribute = (page: Page, selector: string, name: string) => page.locator(`head ${selector}`).getAttribute(name);

/** The address of a sample product, found the way a visitor would. */
async function openProduct(page: Page, locale: "ar" | "en", title = "Sample court sneaker") {
  await page.goto(`/${locale}/discover?q=court`);
  await page.getByRole("main").getByRole("link", { name: title, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

test("a visitor goes from the welcome page to a store without an account", async ({ page }) => {
  await page.goto("/ar");
  await page.getByRole("link", { name: "اتفرّج الأول" }).click();
  await expect(page).toHaveURL("/ar/discover");
  await expect(page.getByRole("navigation", { name: "القائمة الرئيسية" })).toContainText("البراندات");
  await openProduct(page, "ar");
  await expect(page).toHaveURL(/\/ar\/product\/sample-court-sneaker-[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: "اشترِ من المتجر الأصلي" })).toHaveAttribute("href", "https://sole.example/court-sneaker");
  await page.getByRole("main").getByRole("link", { name: "Sample Sole" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Sole" })).toBeVisible();
});

test("saving asks a visitor to join, then brings them back to the product", async ({ page }) => {
  await openProduct(page, "en");
  const product = new URL(page.url()).pathname;
  let sent = 0;
  page.on("request", (request) => void (request.method() === "POST" && sent++));
  for (const name of ["Save Sample court sneaker", "Add Sample court sneaker to a collection", "Report a problem"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("dialog", { name: "This needs an account" })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  }
  expect(sent).toBe(0);

  await page.getByRole("button", { name: "Save Sample court sneaker", exact: true }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Join" }).click();
  await expect(page).toHaveURL(/\/en\/sign-up\?next=/);
  const email = newEmail();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.goto((await readMail(page.request, email)).link);
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.waitForURL(product, { waitUntil: "load" });
  await page.getByRole("button", { name: "Save Sample court sneaker", exact: true }).click();
  await expect(page.getByText("Saved to your LAMMA")).toBeVisible();
});

test("following from a brand page asks a visitor to join", async ({ page }) => {
  await page.goto("/en/brand/sample-sole");
  await page.getByRole("button", { name: "Follow Sample Sole" }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/en/sign-in?next=%2Fbrand%2Fsample-sole");
});

test("personal sections still need an account", async ({ request }) => {
  for (const section of ["home", "brands", "saved", "collections", "alerts", "add", "settings", "admin", "onboarding"]) {
    const answer = await request.get(`/en/${section}`, { maxRedirects: 0 });
    expect(answer.status(), section).toBe(307);
    expect(answer.headers().location, section).toContain(`/en/sign-in?next=%2F${section}`);
  }
});

test("what isn't there answers 404", async ({ page }) => {
  for (const path of ["/en/product/x", `/en/product/${missingId}`, `/ar/product/words-${missingId}`, "/ar/brand/nobody"]) {
    expect((await page.goto(path))!.status(), path).toBe(404);
  }
  await expect(page.getByRole("heading", { level: 1, name: "الصفحة دي مش متاحة" })).toBeVisible();
  expect((await page.request.get(`/photo/share/${missingId}`)).status()).toBe(404);
  expect((await page.request.get("/photo/share/x")).status()).toBe(404);
});

test("a product a shopper added for themselves stays theirs", async ({ page, browser }) => {
  await registerAndSkip(page);
  await page.goto("/en/add");
  await page.getByLabel("Link", { exact: true }).fill(`https://clear.example/${crypto.randomUUID()}`);
  await page.getByRole("button", { name: "Just this product" }).click();
  await page.waitForURL(/\/en\/product\//);
  const address = new URL(page.url()).pathname;
  expect(address).toMatch(/\/product\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Pleated linen skirt" })).toBeVisible();
  expect(await attribute(page, 'meta[name="robots"]', "content")).toBe("noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);

  const visitor = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  expect((await visitor.goto(address))!.status()).toBe(404);
  await expect(visitor.getByRole("main")).not.toContainText("Pleated linen skirt");
  expect(await (await visitor.request.get("/sitemap.xml")).text()).not.toContain(address.split("/").pop());
});

test("a brand only its followers see is not there for a visitor", async ({ page, browser }) => {
  const name = `quiet${crypto.randomUUID().slice(0, 8)}`;
  await registerAndSkip(page);
  await page.goto("/en/add/brand");
  await page.getByLabel("The brand's website").fill(`${name}.example`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Add the brand" }).click();
  await page.waitForURL(/\/en\/brand\//);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByRole("button", { name: `Share ${name}` })).toHaveCount(0);
  const visitor = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  expect((await visitor.goto(`/en/brand/${name}-example`))!.status()).toBe(404);
});

test("a shared link describes the product", async ({ page }) => {
  await openProduct(page, "en");
  await page.reload();
  const address = page.url();
  expect(await attribute(page, 'link[rel="canonical"]', "href")).toBe(address);
  expect(await attribute(page, 'link[hreflang="ar"]', "href")).toBe(address.replace("/en/", "/ar/"));
  expect(await attribute(page, 'meta[property="og:title"]', "content")).toBe("Sample court sneaker | Sample Sole");
  const picture = await page.request.get((await attribute(page, 'meta[property="og:image"]', "content"))!);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
  const facts = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(facts).toMatchObject({ "@type": "Product", name: "Sample court sneaker", offers: { price: 3100, priceCurrency: "EGP" } });
  // The words are decoration: another spelling opens, and names the real address.
  await page.goto(address.replace("sample-court-sneaker", "anything"));
  expect(await attribute(page, 'link[rel="canonical"]', "href")).toBe(address);
});

test("sharing copies the link where there is no share sheet", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await openProduct(page, "en");
  await page.getByRole("button", { name: "Share Sample court sneaker" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
});

test("search engines find public pages only, and one address for each", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /ar/saved");
  expect(robots).toMatch(/Sitemap: .+\/sitemap\.xml/);
  const map = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/ar/discover", "/en/brand/sample-sole", "/en/product/sample-court-sneaker-"]) expect(map).toContain(path);
  for (const path of ["/saved", "/admin", "/sign-in"]) expect(map).not.toContain(path);

  await page.goto("/en/discover?category=bags");
  expect(await attribute(page, 'link[rel="canonical"]', "href")).toMatch(/\/en\/discover\?category=bags$/);
  await page.goto("/en/discover?q=linen");
  expect(await attribute(page, 'meta[name="robots"]', "content")).toBe("noindex");
});
