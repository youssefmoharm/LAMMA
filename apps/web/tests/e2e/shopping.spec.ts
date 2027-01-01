import type { Page } from "@playwright/test";
import { expect, registerAndSkip, test } from "./support";

const cards = (page: Page) => page.getByRole("main").getByRole("article");
const card = (page: Page, title: string) => cards(page).filter({ has: page.getByRole("link", { name: title, exact: true }) }).first();
const save = (page: Page, title: string) => page.getByRole("button", { name: `Save ${title}`, exact: true }).first();

test("the feed holds its order while saving, then follows what was followed", async ({ page }) => {
  await registerAndSkip(page);
  const titles = () => cards(page).getByRole("heading", { level: 3 }).allTextContents();
  // Reading the titles does not wait, and the loading placeholder has none.
  await expect(cards(page).nth(10)).toBeVisible();
  const before = await titles();
  expect(before.length).toBeGreaterThan(9);
  await save(page, "Sample boxy hoodie").click();
  await expect(page.getByText("Saved to your LAMMA")).toBeVisible();
  expect(await titles()).toEqual(before);
  // Not from the suggestions: a brand that another test publishes can take its place there.
  await page.goto("/en/brand/sample-linen");
  const stored = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Follow Sample Linen" }).click();
  await stored;
  await page.goto("/en/home");
  await expect(cards(page).first()).toContainText("Sample Linen");
});

test("save, undo, and find it in Saved", async ({ page }) => {
  await registerAndSkip(page);
  await save(page, "Sample silk scarf").click();
  await expect(page.getByText("Saved to your LAMMA")).toBeVisible();
  await page.goto("/en/saved");
  await expect(cards(page)).toHaveCount(1);
  await save(page, "Sample silk scarf").click();
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cards(page)).toHaveCount(1);
});

test("Saved can be put in order of price", async ({ page }) => {
  await registerAndSkip(page);
  for (const title of ["Sample linen midi dress", "Sample silk scarf"]) {
    // The star lights before the answer arrives, and leaving early can cancel the request.
    const stored = page.waitForResponse((response) => response.request().method() === "POST");
    await save(page, title).click();
    await stored;
  }
  await page.goto("/en/saved?sort=price_asc");
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).first()).toContainText("Sample silk scarf");
  await page.getByRole("combobox", { name: "Sort by" }).selectOption({ label: "Price: high to low" });
  await expect(cards(page).first()).toContainText("Sample linen midi dress");
});

test("a brand's page narrows to one of its categories", async ({ page }) => {
  await page.goto("/en/brand/sample-atelier");
  await expect(cards(page)).toHaveCount(4);
  await page.getByRole("link", { name: "Bags", exact: true }).click();
  await expect(page).toHaveURL(/category=bags/);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Sample leather tote");
});

test("a failed save is undone and reported", async ({ page }) => {
  await registerAndSkip(page);
  await page.route("**/en/home", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await save(page, "Sample silk scarf").click();
  await expect(page.getByText("That didn't save. Try again.")).toBeVisible();
  await expect(save(page, "Sample silk scarf")).toHaveAttribute("aria-pressed", "false");
});

test("a collection from first idea to deletion", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/discover?q=court");
  await card(page, "Sample court sneaker").getByRole("link", { name: "Sample court sneaker" }).click();
  await page.getByRole("button", { name: "Add Sample court sneaker to a collection" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create and add" }).click();
  await expect(dialog.getByText("Fill in this field.")).toBeVisible();
  await dialog.getByLabel("Or start a new one").fill("Summer");
  await dialog.getByRole("button", { name: "Create and add" }).click();
  await expect(dialog.getByText("Added to")).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: "Summer" })).toBeChecked();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(save(page, "Sample court sneaker")).toHaveAttribute("aria-pressed", "true");

  await page.goto("/en/collections");
  await expect(page.getByRole("main")).toContainText("1 product");
  await page.getByRole("link", { name: "Summer" }).click();
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Rename" }).click();
  await dialog.getByLabel("Name").fill("Sahel");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sahel");

  // Undoing an unsave also puts the product back into its collection.
  await save(page, "Sample court sneaker").click();
  await expect(page.getByText("Removed from Saved and 1 collection")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Remove Sample court sneaker from this collection" }).click();
  await expect(page.getByRole("heading", { name: "Ready for its first find" })).toBeVisible();

  // Filled again from Saved, in place.
  await page.getByRole("button", { name: "Add from Saved" }).click();
  const choice = dialog.getByRole("checkbox", { name: "Sample court sneaker" });
  const filed = page.waitForResponse((response) => response.request().method() === "POST" && response.request().postData()!.includes("true"));
  await choice.click();
  await expect(choice).toBeChecked();
  await filed;
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(cards(page)).toHaveCount(1);

  await page.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/en/collections");
  await expect(page.getByRole("heading", { name: "No collections yet" })).toBeVisible();
  await page.goto("/en/saved");
  await expect(cards(page)).toHaveCount(1);
});

test("search and filters survive opening a product and coming back", async ({ page }) => {
  await registerAndSkip(page);
  await page.goto("/en/discover");
  await page.getByRole("searchbox").fill("bags");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=bags/);
  await expect(card(page, "Sample gym bag")).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Up to (EGP)").fill("1000");
  await page.getByLabel("Egyptian brands only").check();
  await page.getByRole("button", { name: "Show results" }).click();
  await expect(cards(page)).toHaveCount(1);
  const address = page.url();
  await card(page, "Sample gym bag").getByRole("link", { name: "Sample gym bag" }).click();
  await expect(page).toHaveURL(/\/product\//);
  await page.goBack();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole("searchbox")).toHaveValue("bags");
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("link", { name: /Up to EGP 1,000/ }).click();
  await expect(cards(page)).toHaveCount(2);
  await page.getByRole("link", { name: "Reset all" }).click();
  await expect(page).toHaveURL("/en/discover");
});

test("Arabic search finds products titled in English", async ({ page }) => {
  await registerAndSkip(page, "ar", "نور");
  await page.goto("/ar/discover");
  await page.getByRole("searchbox").fill("الشنطة");
  await page.keyboard.press("Enter");
  await expect(card(page, "Sample gym bag")).toBeVisible();
  await expect(card(page, "Sample gym bag")).toContainText("ج.م.");
  await expect(page.getByRole("searchbox")).toHaveValue("الشنطة");
});

test("product details say what is known, and lead to the store", async ({ page, context }) => {
  await registerAndSkip(page);
  await page.goto("/en/discover?q=straw");
  await card(page, "Sample straw hat").getByRole("link", { name: "Sample straw hat" }).click();
  const main = page.getByRole("main");
  await expect(main.getByText("See price at the store")).toBeVisible();
  await expect(main.getByText("Not confirmed. Check the store.")).toBeVisible();
  await expect(main.getByText("No photo available")).toBeVisible();
  await context.route("https://linen.example/**", (route) => route.fulfill({ body: "store" }));
  const link = main.getByRole("link", { name: "Visit original store" });
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const [store] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await store.waitForURL("https://linen.example/straw-hat");
});

test("unknown products, brands and collections are not found", async ({ page }) => {
  await registerAndSkip(page);
  for (const path of ["product/nope", `product/${crypto.randomUUID()}`, "brand/nope", `collections/${crypto.randomUUID()}`, "admin", "admin/staff"]) {
    await page.goto(`/en/${path}`);
    await expect(page.getByRole("heading", { name: "This page isn't here" }), path).toBeVisible();
  }
});
