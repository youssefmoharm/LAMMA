import { readFile } from "node:fs/promises";
import pg from "pg";
import { asGoogle, expect, newEmail, password, registerAndSkip, signIn, test } from "./support";

/** Makes every session of this account look an hour old, in the local database only. */
async function age(email: string) {
  const client = new pg.Client("postgresql://lamma_owner:local-only@127.0.0.1:54322/lamma");
  await client.connect();
  await client.query("update accounts.sessions s set created_at = now() - interval '1 hour' from accounts.users u where u.id = s.user_id and u.email = $1", [email]);
  await client.end();
}

test("take a copy, then delete the account for good", async ({ page, browser }) => {
  const { email } = await registerAndSkip(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto("/en/sign-in");
  await signIn(other, email);
  await expect(other).toHaveURL("/en/home");

  await page.goto("/en/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("my-lamma.json");
  const copy = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(copy.account).toMatchObject({ email, sign_in_methods: ["password"] });
  expect(copy.profile.name).toBe("Nour");

  await page.getByRole("link", { name: "Delete my account" }).click();
  await expect(page.getByRole("heading", { name: "Delete your account" })).toBeVisible();
  const understood = page.getByRole("checkbox", { name: /I understand/ });
  const current = page.getByLabel("Current password", { exact: true });
  const submit = page.getByRole("button", { name: "Delete my account for good" });
  await current.fill(password);
  await submit.click();
  await expect(understood).toHaveAccessibleDescription(/Tick this box/);
  await understood.check();
  await current.fill("not-my-password");
  await submit.click();
  await expect(current).toHaveAccessibleDescription(/isn't your current password/);
  await expect(understood).toBeChecked();
  await current.fill(password);
  await submit.click();
  await expect(page).toHaveURL("/en/account-deleted");
  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
  expect((await page.context().cookies()).filter((cookie) => cookie.name.startsWith("lamma.session"))).toEqual([]);

  // The other device is out as well, and the way in is gone.
  await other.goto("/en/saved");
  await expect(other).toHaveURL(/\/en\/sign-in\?/);
  await signIn(other, email);
  await expect(other.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test("an account without a password proves itself with Google", async ({ page }) => {
  const email = newEmail();
  await asGoogle(page, { sub: email, email, name: "Salma Google" });
  await page.goto("/ar/sign-in");
  await page.getByRole("button", { name: "المتابعة باستخدام Google" }).click();
  await page.getByRole("link", { name: "Continue as" }).click();
  await page.getByRole("button", { name: "مش دلوقتي" }).click();
  await page.waitForURL("/ar/home", { waitUntil: "load" });

  await page.goto("/ar/settings/delete");
  const submit = page.getByRole("button", { name: "احذف حسابي نهائيًا" });
  await expect(submit).toBeVisible();
  // Left open too long, the page asks for Google again instead of deleting.
  await age(email);
  await page.getByRole("checkbox").check();
  await submit.click();
  await expect(submit).toBeHidden();
  await page.getByRole("button", { name: "المتابعة باستخدام Google" }).click();
  await page.getByRole("link", { name: "Continue as" }).click();
  await expect(page).toHaveURL("/ar/settings/delete");
  await page.getByRole("checkbox").check();
  await submit.click();
  await expect(page.getByRole("heading", { name: "حسابك اتحذف" })).toBeVisible();
});

test("the copy and the delete page are for signed-in people", async ({ page }) => {
  await page.goto("/my-lamma.json");
  await expect(page).toHaveURL(/\/sign-in\?expired=1/);
  await page.goto("/en/settings/delete");
  await expect(page).toHaveURL(/\/en\/sign-in\?/);
});

test("the legal pages open without an account and are linked where they matter", async ({ page }) => {
  await page.goto("/ar");
  await page.getByRole("contentinfo").getByRole("link", { name: "الخصوصية" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("سياسة الخصوصية");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/en/privacy");
  await page.goto("/en/sign-up");
  await page.getByRole("main").getByRole("link", { name: "terms of use" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms of use");
});
