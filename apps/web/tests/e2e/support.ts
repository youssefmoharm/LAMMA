import { randomInt } from "node:crypto";
import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";

export { expect };
/** Every test comes from a network of its own, so the limits on tries never add up across tests. */
export const test = base.extend({
  // Playwright reads the names out of the braces.
  extraHTTPHeaders: async ({}, provide) => provide({ "X-Forwarded-For": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}` }),
});

const mailpit = "http://127.0.0.1:54324/api/v1";
export const password = "a-good-long-password";
export const newEmail = () => `shopper-${crypto.randomUUID()}@test.example`;

type Mail = { subject: string; html: string; link: string };

/** Waits for the newest local email to this address. `count` is how many should have arrived. */
export async function readMail(request: APIRequestContext, to: string, count = 1): Promise<Mail> {
  let id = "";
  await expect(async () => {
    const found = await (await request.get(`${mailpit}/search`, { params: { query: `to:${to}` } })).json();
    expect(found.messages).toHaveLength(count);
    id = found.messages[0].ID;
  }).toPass({ timeout: 10_000 });
  const mail = await (await request.get(`${mailpit}/message/${id}`)).json();
  const link = /href="([^"]+)"/.exec(mail.HTML)?.[1]?.replaceAll("&amp;", "&") ?? "";
  return { subject: mail.Subject, html: mail.HTML, link };
}

const copy = {
  en: { name: "Name", email: "Email", password: "Password", create: "Create account", confirm: "Confirm and continue", skip: "Skip for now" },
  ar: { name: "الاسم", email: "البريد الإلكتروني", password: "كلمة السر", create: "إنشاء الحساب", confirm: "تأكيد ومتابعة", skip: "مش دلوقتي" },
};

/** Signs up through the real form and email, ending on onboarding. */
export async function register(page: Page, locale: "ar" | "en" = "en", name = "Nour") {
  const t = copy[locale];
  const email = newEmail();
  await page.goto(`/${locale}/sign-up`);
  await page.getByLabel(t.name, { exact: true }).fill(name);
  await page.getByLabel(t.email, { exact: true }).fill(email);
  await page.getByLabel(t.password, { exact: true }).fill(password);
  await page.getByRole("button", { name: t.create }).click();
  const mail = await readMail(page.request, email);
  await page.goto(mail.link);
  await page.getByRole("button", { name: t.confirm }).click();
  await expect(page).toHaveURL(`/${locale}/onboarding`);
  return { email, mail };
}

export async function registerAndSkip(page: Page, locale: "ar" | "en" = "en", name = "Nour") {
  const account = await register(page, locale, name);
  await page.getByRole("button", { name: copy[locale].skip }).click();
  // Home opens as a new page, whose buttons do nothing until it has loaded.
  await page.waitForURL(`/${locale}/home`, { waitUntil: "load" });
  return account;
}

export async function signIn(page: Page, email: string, secret = password) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Sign in" }).click();
}

type Person = { sub: string; email: string; name: string; email_verified?: boolean };

/** Stands in for Google's page. The code it hands back says who signed in, for fake-stores.mjs to read. */
export async function asGoogle(page: Page, person: Person) {
  await page.context().route("https://accounts.google.com/**", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const claims = { email_verified: true, nonce: asked.get("nonce") ?? undefined, ...person };
    const back = new URL(asked.get("redirect_uri")!);
    back.searchParams.set("state", asked.get("state")!);
    back.searchParams.set("code", Buffer.from(JSON.stringify(claims)).toString("base64url"));
    return route.fulfill({ contentType: "text/html", body: `<a href="${back.toString().replaceAll("&", "&amp;")}">Continue as ${person.name}</a>` });
  });
}
