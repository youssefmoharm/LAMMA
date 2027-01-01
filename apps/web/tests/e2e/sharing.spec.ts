import AxeBuilder from "@axe-core/playwright";
import type { Browser, Page } from "@playwright/test";
import { expect, registerAndSkip, test } from "./support";

const copy = {
  en: { create: "Create and add", start: "Or start a new one", done: "Done", open: "Share by link", make: "Create link", preview: "See it as your friends do", stop: "Stop sharing", stopped: "Sharing stopped", own: /Also show what you added yourself/, finds: "Added by the collection's owner", gone: "This link doesn't work", close: "Close" },
  ar: { create: "إنشاء وإضافة", start: "أو ابدأ مجموعة جديدة", done: "تم", open: "مشاركة بلينك", make: "اعمل اللينك", preview: "شوفها زي ما صحابك شايفينها", stop: "وقّف المشاركة", stopped: "المشاركة وقفت", own: /اعرض كمان اللي أضفته بنفسك/, finds: "إضافات صاحب المجموعة", gone: "اللينك ده مش شغال", close: "إغلاق" },
};
type Locale = keyof typeof copy;

const cards = (page: Page) => page.getByRole("main").getByRole("article");
const find = "Pleated linen skirt";

/** A collection with a product everybody sees and one only its owner has described. Ends on its page. */
async function makeCollection(page: Page, locale: Locale) {
  const t = copy[locale];
  await registerAndSkip(page, locale);
  await page.goto(`/${locale}/discover?q=court`);
  await page.getByRole("main").getByRole("link", { name: "Sample court sneaker", exact: true }).click();
  await page.waitForURL(/\/product\//);
  await page.getByRole("button", { name: locale === "en" ? "Add Sample court sneaker to a collection" : "إضافة Sample court sneaker لمجموعة" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(t.start).fill("Sahel");
  await dialog.getByRole("button", { name: t.create }).click();
  await expect(dialog.getByRole("checkbox", { name: "Sahel" })).toBeChecked();

  await page.goto(`/${locale}/add`);
  await page.getByLabel(locale === "en" ? "Link" : "اللينك", { exact: true }).fill(`https://clear.example/${crypto.randomUUID()}`);
  await page.getByRole("button", { name: locale === "en" ? "Just this product" : "المنتج ده بس" }).click();
  await page.waitForURL(/\/product\//);
  await page.getByRole("button", { name: locale === "en" ? `Add ${find} to a collection` : `إضافة ${find} لمجموعة` }).click();
  await dialog.getByRole("checkbox", { name: "Sahel" }).click();
  await expect(dialog.getByRole("checkbox", { name: "Sahel" })).toBeChecked();
  await page.goto(`/${locale}/collections`);
  await page.getByRole("link", { name: "Sahel" }).click();
  await expect(cards(page)).toHaveCount(2);
}

/** Makes the link and returns its address. */
async function share(page: Page, locale: Locale) {
  await page.getByRole("button", { name: copy[locale].open }).click();
  await page.getByRole("dialog").getByRole("button", { name: copy[locale].make }).click();
  return (await page.getByRole("dialog").getByRole("link", { name: copy[locale].preview }).getAttribute("href"))!;
}

const visit = async (browser: Browser, viewport: { width: number; height: number }) =>
  (await browser.newContext({ baseURL: "http://localhost:3000", viewport })).newPage();

async function expectSound(page: Page, selector: string) {
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}px`).toBeLessThanOrEqual(0);
  }
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  const { violations } = await new AxeBuilder({ page }).include(selector).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
}

for (const locale of ["ar", "en"] as const) {
  test(`${locale}: an owner shares a collection, chooses what shows, then stops`, async ({ page, browser }) => {
    test.slow();
    const t = copy[locale];
    await makeCollection(page, locale);
    const address = await share(page, locale);
    expect(address).toMatch(new RegExp(`^/${locale}/shared/[0-9a-f-]{36}$`));

    const friend = await visit(browser, page.viewportSize()!);
    expect((await friend.goto(address))!.status()).toBe(200);
    await expect(friend.getByRole("heading", { level: 1, name: "Sahel" })).toBeVisible();
    await expect(cards(friend)).toHaveCount(1);
    await expect(friend.getByRole("main")).not.toContainText(find);
    await expect(friend.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    expect(await friend.locator('head meta[name="robots"]').getAttribute("content")).toContain("noindex");
    expect(await friend.locator('head meta[property="og:title"]').getAttribute("content")).toBe("Sahel");
    expect(await friend.locator('head meta[property="og:image"]').getAttribute("content")).toContain("/photo/share/");

    // The box moves before the answer arrives.
    const stored = page.waitForResponse((response) => response.request().method() === "POST");
    await page.getByRole("dialog").getByRole("checkbox", { name: t.own }).check();
    await stored;
    await expectSound(page, "dialog[open]");
    await friend.reload();
    await expect(friend.getByRole("heading", { level: 2, name: t.finds })).toBeVisible();
    await expect(cards(friend)).toHaveCount(2);
    const card = cards(friend).filter({ hasText: find });
    await expect(card.getByRole("heading").getByRole("link")).toHaveAttribute("href", /^https:\/\/clear\.example\//);
    // The owner's price stays with the owner.
    await expect(card).not.toContainText(/1,450|1450|١٤٥٠|١٬٤٥٠/);
    const photo = (await card.locator("img").getAttribute("src"))!;
    expect((await friend.request.get(photo)).status()).toBe(200);
    await expectSound(friend, "main");

    await page.getByRole("dialog").getByRole("button", { name: t.stop }).click();
    await expect(page.getByText(t.stopped)).toBeVisible();
    expect((await friend.goto(address))!.status()).toBe(404);
    await expect(friend.getByRole("heading", { level: 1, name: t.gone })).toBeVisible();
    expect((await friend.request.get(photo)).status()).toBe(404);
    const next = await share(page, locale);
    expect(next).not.toBe(address);
  });
}

test("a friend saves from a shared collection after joining, and can add its finds", async ({ page, browser }) => {
  test.slow();
  await makeCollection(page, "en");
  const address = await share(page, "en");
  const stored = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("dialog").getByRole("checkbox", { name: copy.en.own }).check();
  await stored;

  const friend = await visit(browser, page.viewportSize()!);
  await friend.goto(address);
  await friend.getByRole("button", { name: "Save Sample court sneaker" }).click();
  await expect(friend.getByRole("dialog").getByRole("link", { name: "Join" })).toHaveAttribute("href", `/en/sign-up?next=${encodeURIComponent(address.slice(3))}`);
  await registerAndSkip(friend, "en", "Friend");
  await friend.goto(address);
  await friend.getByRole("button", { name: "Save Sample court sneaker" }).click();
  await expect(friend.getByText("Saved to your LAMMA")).toBeVisible();
  await friend.getByRole("link", { name: `Add ${find} to your LAMMA` }).click();
  await expect(friend.getByLabel("Link", { exact: true })).toHaveValue(/^https:\/\/clear\.example\//);
});

test("without a share sheet the link is copied, and says so inside the dialog", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await makeCollection(page, "en");
  const address = await share(page, "en");
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByRole("dialog").getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(address, page.url()).toString());
});

test("a link that opens nothing answers 404", async ({ request }) => {
  for (const key of ["x", crypto.randomUUID()]) expect((await request.get(`/en/shared/${key}`)).status(), key).toBe(404);
  expect((await request.get(`/photo/shared-${crypto.randomUUID()}-${crypto.randomUUID()}?w=400`)).status()).toBe(404);
});
