import { createHmac } from "node:crypto";
import path from "node:path";
import type { Page } from "@playwright/test";
import pg from "pg";
import { visitsTo } from "../support/visits.mjs";
import { expect, registerAndSkip, test as base } from "./support";

// Limits are used up in the local database, because reaching them for real would take thousands of requests.
const test = base.extend<{ db: pg.Client }>({
  db: async ({}, provide) => {
    const db = new pg.Client({ connectionString: "postgresql://lamma_owner:local-only@127.0.0.1:54322/lamma" });
    await db.connect();
    await provide(db);
    await db.end();
  },
});
test.beforeAll(() => {
  if (!process.env.AUTH_SECRET) process.loadEnvFile(path.join(import.meta.dirname, "../../.env.local"));
});

const unique = () => crypto.randomUUID().slice(0, 8);
const userId = async (db: pg.Client, email: string): Promise<string> =>
  (await db.query("select id from accounts.users where email = $1", [email])).rows[0].id;

/** Leaves room for this many more tries. The key is made the way lib/limits.ts makes it. */
async function leave(db: pg.Client, room: number, max: number, ...parts: string[]) {
  const key = createHmac("sha256", process.env.AUTH_SECRET!).update(JSON.stringify(parts)).digest("base64url");
  await db.query(
    `insert into accounts.attempts (key, count, resets_at) values ($1, $2, now() + interval '10 minutes')
     on conflict (key) do update set count = excluded.count, resets_at = excluded.resets_at`, [key, max - room]);
}

/**
 * Products that anybody can open. Other tests publish products of private brands, which rightly answer 404 here.
 * The date leaves out the product whose brand changes while "only photos of openly listed brands" runs.
 */
const openlyListed = `p.status = 'published' and p.published_at > '2001-01-01' and (p.brand_id is null or exists (
  select 1 from public.brands b where b.id = p.brand_id and b.status = 'published' and b.listing = 'public'))`;

const publicPhoto = async (db: pg.Client, offset = 0): Promise<string> =>
  (await db.query(
    `select i.id from public.product_images i join public.products p on p.id = i.product_id
     where ${openlyListed} order by i.id offset $1 limit 1`, [offset])).rows[0].id;

/** Follows a new invented store and opens Home, where its products are. Returns its address. */
async function followStore(page: Page): Promise<string> {
  const site = `shopify-${unique()}.example`;
  await page.goto("/en/add/brand");
  await page.locator('input[name="link"]').fill(`https://${site}/`);
  await page.locator('input[name="link"]').press("Enter");
  await page.locator('input[name="name"]').press("Enter");
  await expect(page).toHaveURL(/\/en\/brand\//);
  await page.goto("/en/home");
  return site;
}

/** A saved product's details, open for correction. Returns the link's id. */
async function openReview(page: Page): Promise<string> {
  await page.goto("/en/add");
  await page.getByLabel("Link", { exact: true }).fill(`https://clear.example/${unique()}`);
  await page.getByRole("button", { name: "Just this product" }).click();
  await page.getByRole("link", { name: "Correct the details" }).click();
  await expect(page.getByRole("heading", { name: "Correct the details" })).toBeVisible();
  return /add\/([0-9a-f-]{36})/.exec(page.url())![1]!;
}
async function usePhoto(page: Page, link: string) {
  await page.getByLabel("Use another photo by link").fill(link);
  await page.getByRole("button", { name: "Use", exact: true }).click();
}

test("photos stop for a network that asks for too many, and others carry on", async ({ request, playwright, db, baseURL }) => {
  const address = "203.0.113." + (1 + Math.floor(Math.random() * 250));
  const crowd = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": address } });
  const photo = `/photo/${await publicPhoto(db)}?w=240`;
  await leave(db, 1, 3000, "photos", address);
  const last = await crowd.get(photo);
  expect(last.status()).toBe(200);
  const refused = await crowd.get(photo);
  expect(refused.status()).toBe(429);
  // A shared cache must never hand one network's refusal to everybody.
  expect(refused.headers()["cache-control"]).toBe("no-store");
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
  // What the browser already has costs nothing, so it is still confirmed.
  expect((await crowd.get(photo, { headers: { "If-None-Match": last.headers().etag! } })).status()).toBe(304);
  expect((await request.get(photo)).status()).toBe(200);
  await crowd.dispose();
});

test("pictures for shared links stop for a network that asks for too many", async ({ playwright, db, baseURL }) => {
  const address = "198.51.100." + (1 + Math.floor(Math.random() * 250));
  const crowd = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": address } });
  const picture = `/photo/share/${await publicPhoto(db)}`;
  await leave(db, 1, 300, "share images", address);
  expect((await crowd.get(picture)).status()).toBe(200);
  const refused = await crowd.get(picture);
  expect(refused.status()).toBe(429);
  expect(refused.headers()["cache-control"]).toBe("no-store");
  await crowd.dispose();
});

test("photos stop for one person without stopping their network", async ({ page, request, db }) => {
  const { email } = await registerAndSkip(page);
  // Home's own photos would count too.
  await page.goto("/en/settings", { waitUntil: "networkidle" });
  const photo = `/photo/${await publicPhoto(db, 1)}?w=240`;
  await leave(db, 1, 600, "photos", "person", await userId(db, email));
  expect((await page.request.get(photo)).status()).toBe(200);
  expect((await page.request.get(photo)).status()).toBe(429);
  // Signed out, from the same network.
  expect((await request.get(photo)).status()).toBe(200);
});

test("over the limit, saving from a store does not contact it", async ({ page, db }) => {
  const { email } = await registerAndSkip(page);
  const site = await followStore(page);
  await expect(page.getByRole("button", { name: "Save Men's boxy tee" })).toBeVisible();

  await db.query(
    `insert into public.url_submissions (user_id, submitted_url, canonical_url, domain, channel)
     select $1, 'https://filler.example/', 'https://filler.example/', 'filler.example', 'paste' from generate_series(1, 20)`, [await userId(db, email)]);
  const before = visitsTo(`${site}/api/`);
  expect(before).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Save Men's boxy tee" }).click();
  await expect(page.getByText("You've saved a lot in a short time.")).toBeVisible();
  expect(visitsTo(`${site}/api/`)).toBe(before);
});

test("a product saved from a store keeps its own address", async ({ page, db }) => {
  const { email } = await registerAndSkip(page);
  const site = await followStore(page);
  await page.getByRole("button", { name: "Save Men's boxy tee" }).click();
  await expect(page.getByText("Saved to your LAMMA")).toBeVisible();
  const { rows } = await db.query(
    `select p.product_url, p.canonical_url, s.custom_url from public.saved_products s
     join public.products p on p.id = s.product_id where s.user_id = $1`, [await userId(db, email)]);
  const link = `https://${site}/products/men-1`;
  expect(rows).toEqual([{ product_url: link, canonical_url: link, custom_url: link }]);
});

test("photo links that fail count too, and are not fetched past the limit", async ({ page, db }) => {
  const { email } = await registerAndSkip(page);
  await openReview(page);
  await leave(db, 1, 30, "links", await userId(db, email));
  const name = `missing-${unique()}`;
  await usePhoto(page, `https://images.example/${name}-1.jpg`);
  await expect(page.getByText("We couldn't get a photo from that link.")).toBeVisible();
  await usePhoto(page, `https://images.example/${name}-2.jpg`);
  await expect(page.getByText("Too many attempts.")).toBeVisible();
  expect(visitsTo(`images.example/${name}-1`)).toBe(1);
  expect(visitsTo(`images.example/${name}-2`)).toBe(0);
});

test("a full set of photos is refused before anything is fetched", async ({ page, db }) => {
  await registerAndSkip(page);
  const id = await openReview(page);
  await db.query(
    `update public.url_submissions set extracted = jsonb_set(extracted, '{images}',
       (select jsonb_agg('https://images.example/linen-dress.jpg'::text) from generate_series(1, 24))) where id = $1`, [id]);
  const name = `extra-${unique()}`;
  await usePhoto(page, `https://images.example/${name}.jpg`);
  await expect(page.getByText("That's the most photos one product can have.")).toBeVisible();
  expect(visitsTo(`images.example/${name}`)).toBe(0);
});

test("a short link is not followed past the limit", async ({ page, db }) => {
  const { email } = await registerAndSkip(page);
  await leave(db, 0, 30, "links", await userId(db, email));
  await page.goto("/en/add/brand");
  await page.locator('input[name="link"]').fill(`https://bit.ly/${unique()}`);
  await page.locator('input[name="link"]').press("Enter");
  await expect(page.getByText("You've added a lot of links in a short time.")).toBeVisible();
});

test("views stop counting past the limit, and the page still opens", async ({ page, db }) => {
  const { email } = await registerAndSkip(page);
  const id = await userId(db, email);
  const { rows: products } = await db.query(`select p.id from public.products p where ${openlyListed} order by p.id limit 2`);
  const views = async () => Number((await db.query("select count(*) from public.product_events where user_id = $1", [id])).rows[0].count);
  await leave(db, 1, 100, "events", "view", id);
  await page.goto(`/en/product/${products[0].id}`);
  await expect.poll(views).toBe(1);
  const recorded = page.waitForResponse((response) => response.request().method() === "POST");
  await page.goto(`/en/product/${products[1].id}`);
  expect((await recorded).status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await views()).toBe(1);
});

test("only photos of openly listed brands are kept by shared caches", async ({ request, db }) => {
  const name = `quiet-${unique()}`;
  const brand = (await db.query(
    "insert into public.brands (slug, name, status, listing) values ($1, $1, 'published', 'private') returning id", [name])).rows[0].id;
  // Dated long ago, so that it stays out of the lists other tests are reading.
  const product = (await db.query(
    `insert into public.products (merchant_id, product_url, canonical_url, source, status, title, published_at, brand_id)
     select id, $1, $1, 'admin', 'published', $2, '2000-01-01', $3 from public.merchants limit 1 returning id`,
    [`https://${name}.example/item`, name, brand])).rows[0].id;
  try {
    const image = (await db.query(
      "insert into public.product_images (product_id, url) values ($1, 'https://images.example/linen-dress.jpg') returning id", [product])).rows[0].id;
    const cache = async () => (await request.get(`/photo/${image}?w=240`)).headers()["cache-control"];
    expect(await cache()).not.toContain("public");
    await db.query("update public.brands set listing = 'public' where id = $1", [brand]);
    expect(await cache()).toContain("public");
    await db.query("update public.brands set status = 'archived' where id = $1", [brand]);
    expect(await cache()).not.toContain("public");
    await db.query("update public.products set brand_id = null where id = $1", [product]);
    expect(await cache()).toContain("public");
  } finally {
    await db.query("delete from public.products where id = $1", [product]);
    await db.query("delete from public.brands where id = $1", [brand]);
  }
});
