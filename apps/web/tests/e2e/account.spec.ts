import type { Page } from "@playwright/test";
import { asGoogle, expect, newEmail, password, readMail, register, registerAndSkip, signIn, test } from "./support";

const newPassword = "another-long-password";

async function signUp(page: Page, email: string, secret = password) {
  await page.goto("/en/sign-up");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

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

test("a confirmation link signs in only where the account was opened", async ({ page, browser }) => {
  const { email, mail } = await register(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto(mail.link);
  await other.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(other).toHaveURL("/en/sign-in?confirmed=1");
  await expect(other.getByText("Your email is confirmed. Sign in to continue.")).toBeVisible();
  await signIn(other, email);
  await expect(other).toHaveURL("/en/onboarding");
});

test("a link that was cut short or made up is refused", async ({ page }) => {
  await page.goto("/en/confirm?token=abc");
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await page.goto("/en/reset-password?token=abc");
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
});

test("an unconfirmed account cannot sign in, and can ask for a new link", async ({ page }) => {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/en/sign-in");
  await signIn(page, email);
  await expect(page.getByText("Confirm your email before signing in.")).toBeVisible();
  await page.getByRole("button", { name: "Send it again" }).click();
  await expect(page.getByText("a new link is on its way")).toBeVisible();
  await readMail(page.request, email, 2);
});

test("signing up with a taken email tells only its owner", async ({ page, browser }) => {
  const { email } = await register(page);
  const other = await (await browser.newContext()).newPage();
  await signUp(other, email, newPassword);
  const mail = await readMail(page.request, email, 2);
  expect(mail.subject).toBe("You already have a LAMMA account");
  expect(new URL(mail.link).pathname).toBe("/en/sign-in");
  // The password typed by a stranger opens nothing.
  await other.goto(mail.link);
  await signIn(other, email, newPassword);
  await expect(other.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test("a stranger's unfinished sign-up is gone once the owner of the address signs up", async ({ page, browser }) => {
  const email = newEmail();
  const stranger = await (await browser.newContext()).newPage();
  await signUp(stranger, email, newPassword);
  const { link: old } = await readMail(page.request, email);

  await signUp(page, email);
  await stranger.goto(old);
  await stranger.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(stranger.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await page.goto((await readMail(page.request, email, 2)).link);
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(page).toHaveURL("/en/onboarding");
  await stranger.goto("/en/sign-in");
  await signIn(stranger, email, newPassword);
  await expect(stranger.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test("reset a forgotten password", async ({ page, browser }) => {
  const { email } = await registerAndSkip(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto("/en/forgot-password");
  await other.getByLabel("Email", { exact: true }).fill(email);
  await other.getByRole("button", { name: "Send reset link" }).click();
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const { link, subject } = await readMail(other.request, email, 2);
  expect(subject).toBe("Choose a new LAMMA password");
  await other.goto(link);
  await other.getByLabel("New password", { exact: true }).fill(newPassword);
  await other.getByRole("button", { name: "Save new password" }).click();
  await expect(other).toHaveURL("/en/home");

  const third = await (await browser.newContext()).newPage();
  await third.goto(link);
  await expect(third.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await third.goto("/en/sign-in");
  await signIn(third, email);
  await expect(third.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
  await signIn(third, email, newPassword);
  await expect(third).toHaveURL("/en/home");
});

test("asking to reset an unknown address looks the same", async ({ page }) => {
  await page.goto("/en/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(newEmail());
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("change the password from settings", async ({ page, browser }) => {
  const { email } = await registerAndSkip(page);
  await page.goto("/en/settings");
  await page.getByRole("link", { name: "Change password" }).click();
  const current = page.getByLabel("Current password", { exact: true });
  const next = page.getByLabel("New password", { exact: true });
  const save = page.getByRole("button", { name: "Save new password" });
  await current.fill("not-my-password");
  await next.fill(newPassword);
  await save.click();
  await expect(current).toHaveAccessibleDescription(/isn't your current password/);
  await current.fill(password);
  await next.fill(password);
  await save.click();
  await expect(next).toHaveAccessibleDescription(/different from your current one/);
  await current.fill(password);
  await next.fill(newPassword);
  await save.click();
  await expect(page.getByText("Your password has changed")).toBeVisible();
  await page.getByRole("link", { name: "Back to account" }).click();
  await expect(page).toHaveURL("/en/settings");

  const other = await (await browser.newContext()).newPage();
  await other.goto("/en/sign-in");
  await signIn(other, email, newPassword);
  await expect(other).toHaveURL("/en/home");
});

test("continue with Google, then add a password", async ({ page, browser }) => {
  const email = newEmail();
  await asGoogle(page, { sub: email, email, name: "Salma Google" });
  await page.goto("/en/sign-in?next=/brands");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("link", { name: "Continue as Salma Google" }).click();
  await expect(page).toHaveURL("/en/onboarding");
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.waitForURL("/en/home", { waitUntil: "load" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Salma Google");
  await page.goto("/en/settings/password");
  await expect(page.getByLabel("Current password", { exact: true })).toBeHidden();
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your password has changed")).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.goto("/en/sign-in");
  await signIn(other, email);
  await expect(other).toHaveURL("/en/home");
});

test("Google opens the account that already has the address, and drops one nobody confirmed", async ({ page, browser }) => {
  const { email } = await registerAndSkip(page, "en", "Nour First");
  const mine = await (await browser.newContext()).newPage();
  await asGoogle(mine, { sub: email, email, name: "Nour Google" });
  await mine.goto("/en/sign-in");
  await mine.getByRole("button", { name: "Continue with Google" }).click();
  await mine.getByRole("link", { name: "Continue as" }).click();
  await expect(mine.getByRole("heading", { level: 1 })).toContainText("Nour First");

  const taken = newEmail();
  const stranger = await (await browser.newContext()).newPage();
  await signUp(stranger, taken, newPassword);
  const owner = await (await browser.newContext()).newPage();
  await asGoogle(owner, { sub: taken, email: taken, name: "Owner" });
  await owner.goto("/en/sign-in");
  await owner.getByRole("button", { name: "Continue with Google" }).click();
  await owner.getByRole("link", { name: "Continue as" }).click();
  await expect(owner).toHaveURL("/en/onboarding");
  await stranger.goto("/en/sign-in");
  await signIn(stranger, taken, newPassword);
  await expect(stranger.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test("a Google sign-in that did not finish says so", async ({ page }) => {
  await page.context().route("https://accounts.google.com/**", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    return route.fulfill({ contentType: "text/html", body: `<a href="${asked.get("redirect_uri")}?error=access_denied&amp;state=${asked.get("state")}">Cancel</a>` });
  });
  await page.goto("/ar/sign-in");
  await page.getByRole("button", { name: "المتابعة باستخدام Google" }).click();
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByText("تسجيل الدخول بـ Google ما اكتملش")).toBeVisible();
  // A return that nobody here asked for.
  await page.goto("/api/auth/callback/google?code=abc&state=made-up");
  await expect(page).toHaveURL(/\/ar\/sign-in\?error=/);
  expect((await page.request.get("/api/auth/get-session")).status()).toBe(404);
});

test("guessing a password stops after ten tries", async ({ page }) => {
  const { email } = await registerAndSkip(page);
  await page.context().clearCookies();
  await page.goto("/en/sign-in");
  for (let count = 0; count < 10; count += 1) {
    await signIn(page, email, `wrong-password-${count}`);
    await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  }
  await signIn(page, email);
  await expect(page.getByText("Too many attempts.")).toBeVisible();
});

test("asking for one confirmation email after another stops, and says why", async ({ page }) => {
  const email = newEmail();
  await signUp(page, email);
  await page.goto("/en/sign-in");
  await signIn(page, email);
  const again = page.getByRole("button", { name: "Send it again" });
  for (let count = 2; count <= 5; count += 1) {
    await again.click();
    await readMail(page.request, email, count);
  }
  await expect(again).toBeEnabled();
  await again.click();
  await expect(page.getByText("We've sent several emails to this address.")).toBeVisible();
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
  const session = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("lamma."));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((cookie) => cookie.httpOnly)).toBe(true);
});
