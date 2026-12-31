import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, register, registerAndSkip, test } from "./support";

const pages = ["home", "discover", "discover?q=sample&max=2000", "discover?q=zzzz", "discover/brands", "brand/sample-sole", "brands", "saved", "collections", "add", "add?text=Nothing%20to%20open%20here", "add/brand", "settings", "settings/interests", "reset-password"];

async function expectSound(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const size = page.viewportSize()!;
  for (const width of [320, size.width]) {
    await page.setViewportSize({ ...size, width });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
  }
  // A placeholder pulses until its list arrives, and is then cancelled rather than finished.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
  // The title follows a moment after a page opened from another one.
  await expect(page).toHaveTitle(/./);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
}

for (const locale of ["ar", "en"] as const) {
  test(`${locale}: public pages are accessible and fit the screen`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ["", "/sign-in", "/sign-up", "/forgot-password", "/confirm", "/discover", "/discover?q=zzzz", "/discover/brands", "/brand/sample-sole", "/brand/nobody", "/nowhere"]) await expectSound(page, `/${locale}${path}`);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
  });
  test(`${locale}: app pages are accessible and fit the screen`, async ({ page }) => {
    test.slow();
    await registerAndSkip(page, locale, locale === "ar" ? "نور" : "Nour");
    for (const path of pages) await expectSound(page, `/${locale}/${path}`);
  });
}

test("the first visit follows the browser language, and falls back to Arabic", async ({ browser }) => {
  for (const [language, expected] of [["en-GB", "/en"], ["ar-EG", "/ar"], ["fr-FR", "/ar"]] as const) {
    const page = await (await browser.newContext({ locale: language })).newPage();
    await page.goto("/");
    await expect(page).toHaveURL(expected);
  }
});

test("follow and unfollow a brand", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/discover");
  const follow = page.getByRole("button", { name: "Follow Sample Street" });
  // The button changes before the answer arrives, and leaving early can cancel the request.
  const stored = page.waitForResponse((response) => response.request().method() === "POST");
  await follow.click();
  await stored;
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await expect(follow).toHaveText("Following");
  await page.goto("/en/brands");
  await expect(page.getByRole("main")).toContainText("Sample Street");
  await follow.click();
  await expect(page.getByRole("heading", { name: "No brands yet" })).toBeVisible();
});

test("a failed follow is undone and reported", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/discover");
  await page.route("**/en/discover", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  const follow = page.getByRole("button", { name: "Follow Sample Street" });
  await follow.click();
  await expect(page.getByText("That didn't save. Try again.")).toBeVisible();
  await expect(follow).toHaveAttribute("aria-pressed", "false");
});

test("profile, photo, notifications and interests are kept", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/settings");
  const username = `nour_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByLabel("Promotions from brands I follow").check();
  await page.getByRole("button", { name: "Save notifications" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toHaveCount(2);

  const photo = page.locator('input[type="file"]');
  await photo.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<svg/>") });
  await expect(page.getByText("Choose a JPG, PNG or WebP image.")).toBeVisible();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await photo.setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("main").locator('img[src^="/photo/avatar-"]')).toBeVisible();

  await page.getByRole("link", { name: "Pick interests" }).click();
  await page.getByRole("checkbox", { name: "Sportswear" }).check();
  await page.getByRole("button", { name: "Save interests" }).click();
  await expect(page).toHaveURL("/en/settings");
  await page.reload();
  await expect(page.getByRole("main")).toContainText("Sportswear");
  await expect(page.getByLabel("Username")).toHaveValue(username);
  await expect(page.getByLabel("Promotions from brands I follow")).toBeChecked();
  await expect(page.getByRole("main").locator('img[src^="/photo/avatar-"]')).toBeVisible();
});

test("switching language keeps the page and mirrors the layout", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/discover");
  await page.getByRole("link", { name: "العربية" }).click();
  await expect(page).toHaveURL("/ar/discover");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("اكتشف");
  const [button, name] = await Promise.all([
    page.getByRole("button", { name: /Sample Atelier/ }).boundingBox(),
    page.getByRole("heading", { name: "Sample Atelier" }).boundingBox(),
  ]);
  expect(button!.x).toBeLessThan(name!.x);
});

test("Arabic sign-up sends an Arabic email", async ({ page }) => {
  const { mail } = await registerAndSkip(page, "ar", "نور");
  expect(mail.subject).toBe("أكّد حسابك في لَمّة");
  expect(mail.html).toContain('dir="rtl"');
  expect(mail.link).toContain("/ar/confirm?");
});

test("Home opens after onboarding even if the browser asked for it too early", async ({ page }) => {
  await register(page);
  // Links load ahead of time, and before onboarding the answer for Home is "go to
  // onboarding". Reusing it afterwards would loop between the two on a blank page.
  let answers = "";
  await page.route(/\/en\/home\?_rsc/, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body });
    answers += body;
  });
  await page.evaluate(() => (window as unknown as { next: { router: { prefetch(href: string): void } } }).next.router.prefetch("/en/home"));
  await expect.poll(() => answers).toContain("NEXT_REDIRECT");
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("main").getByRole("article").nth(10)).toBeVisible();
});

test("a file that isn't there is not found, not an error", async ({ request }) => {
  for (const name of ["favicon.ico", "humans.txt", "sitemap.txt"]) {
    expect((await request.get(`/${name}`)).status(), name).toBe(404);
  }
});
