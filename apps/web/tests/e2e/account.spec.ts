import { expect, test } from "@playwright/test";
import { newEmail, password, readMail, register, registerAndSkip, signIn } from "./support";

test("sign up, choose interests and brands, and find them again after signing back in", async ({ page }) => {
  const { email, mail } = await register(page);
  expect(mail.subject).toBe("Confirm your LAMMA account");

  await page.getByRole("checkbox", { name: "Streetwear" }).check();
  await page.getByRole("checkbox", { name: "Bags" }).check();
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Any favorites here?" })).toBeFocused();
  await page.getByRole("checkbox", { name: "Sample Atelier" }).check();
  await page.getByRole("button", { name: "Finish" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hello, ");
  await expect(page.getByRole("main")).toContainText("Picked from the brands you follow");

  await page.getByRole("link", { name: "Account and settings" }).click();
  await expect(page.getByRole("main")).toContainText("Streetwear");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/en");

  await page.goto("/en/brands");
  await expect(page).toHaveURL("/en/sign-in?next=%2Fbrands");
  await signIn(page, email);
  await expect(page).toHaveURL("/en/brands");
  await expect(page.getByRole("main")).toContainText("You follow 1 brand.");
});

test("a confirmation link works once", async ({ page, browser }) => {
  const { mail } = await register(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto(mail.link);
  await other.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(other.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
});

test("an unconfirmed account cannot sign in, and can ask for a new link", async ({ page }) => {
  const email = newEmail();
  await page.goto("/en/sign-up");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto("/en/sign-in");
  await signIn(page, email);
  await expect(page.getByText("Confirm your email before signing in.")).toBeVisible();
  await page.waitForTimeout(1100); // Local limit: one email a second.
  await page.getByRole("button", { name: "Send it again" }).click();
  await expect(page.getByText("a new link is on its way")).toBeVisible();
  await readMail(page.request, email, 2);
});

test("signing up with a taken email reveals nothing", async ({ page, browser }) => {
  const { email } = await register(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto("/en/sign-up");
  await other.getByLabel("Email", { exact: true }).fill(email);
  await other.getByLabel("Password", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Create account" }).click();
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("reset a forgotten password", async ({ page, browser }) => {
  const { email } = await registerAndSkip(page);
  const other = await (await browser.newContext()).newPage();
  await other.waitForTimeout(1100);
  await other.goto("/en/forgot-password");
  await other.getByLabel("Email", { exact: true }).fill(email);
  await other.getByRole("button", { name: "Send reset link" }).click();
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await other.goto((await readMail(other.request, email, 2)).link);
  await other.getByRole("button", { name: "Continue" }).click();
  await other.getByLabel("New password", { exact: true }).fill("another-long-password");
  await other.getByRole("button", { name: "Save new password" }).click();
  await expect(other).toHaveURL("/en/home");

  const third = await (await browser.newContext()).newPage();
  await third.goto("/en/sign-in");
  await signIn(third, email);
  await expect(third.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
  await signIn(third, email, "another-long-password");
  await expect(third).toHaveURL("/en/home");
});

test("form mistakes are explained beside the field and input is kept", async ({ page }) => {
  await page.goto("/en/sign-up");
  await page.getByLabel("Email", { exact: true }).fill("not-an-email");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Email", { exact: true })).toHaveAccessibleDescription(/valid email/);
  await expect(page.getByLabel("Password", { exact: true })).toHaveAccessibleDescription(/at least 8/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("not-an-email");
});

test("sign-in never continues to another site", async ({ page }) => {
  const { email } = await registerAndSkip(page);
  await page.context().clearCookies();
  await page.goto("/en/sign-in?next=//evil.example/x");
  await signIn(page, email);
  await expect(page).toHaveURL("/en/home");
});

test("the session cookie is hidden from page scripts", async ({ page }) => {
  await registerAndSkip(page);
  const session = (await page.context().cookies()).filter((cookie) => cookie.name.includes("auth-token"));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((cookie) => cookie.httpOnly)).toBe(true);
});
