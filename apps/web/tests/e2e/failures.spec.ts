import pg from "pg";
import { expect, signIn, test as base } from "./support";

const test = base.extend<{ db: pg.Client }>({
  db: async ({}, provide) => {
    const db = new pg.Client({ connectionString: "postgresql://lamma_owner:local-only@127.0.0.1:54322/lamma" });
    await db.connect();
    await provide(db);
    await db.end();
  },
});

const report = (message: string, route = "/en/product/[id]") => ({ headers: { "Sec-Fetch-Site": "same-origin" }, data: { message, route } });

test("a page that breaks in the browser is counted for staff, without what somebody typed", async ({ page, request }) => {
  const id = crypto.randomUUID().slice(0, 4);
  expect((await request.post("/api/failures", report(`TypeError: broken${id} "nour"`))).status()).toBe(204);
  await page.goto("/en/sign-in");
  await signIn(page, "admin@lamma.test", "local-admin-only");
  await expect(page).toHaveURL("/en/home");
  await expect(async () => {
    await page.goto("/en/admin/failures");
    await expect(page.getByRole("row").filter({ hasText: `broken${id} [text]` })).toContainText("In the browser", { timeout: 1_000 });
  }).toPass();
  await expect(page.getByRole("main")).not.toContainText("nour");
});

test("one network can report only a few failures, and only from LAMMA's own pages", async ({ request }) => {
  expect((await request.post("/api/failures", { data: { message: "x", route: "/en" } })).status()).toBe(403);
  expect((await request.post("/api/failures", report("x", "/en/home?q=nour"))).status()).toBe(400);
  for (const status of [204, 204, 429]) expect((await request.post("/api/failures", report("Limit test"))).status()).toBe(status);
});

test("the health page says whether the site works, and nothing else", async ({ request, db }) => {
  const key = `test-${crypto.randomUUID()}`;
  await db.query("insert into operations.failures (key, place, message, times) values ($1, 'page', 'Many test failures', 1000)", [key]);
  try {
    const answer = await request.get("/api/health");
    expect(answer.status()).toBe(503);
    expect(answer.headers()["cache-control"]).toBe("no-store");
    expect(await answer.json()).toEqual({ database: "ok", failures: "many" });
  } finally {
    await db.query("delete from operations.failures where key = $1", [key]);
  }
});

test("a page's address is never passed on, and nothing is counted outside the real site", async ({ page }) => {
  const counters: string[] = [];
  page.on("request", (request) => { if (/insights|analytics/.test(request.url())) counters.push(request.url()); });
  const response = await page.goto("/en/discover?q=nour");
  expect(response!.headers()["referrer-policy"]).toBe("strict-origin");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page).toHaveURL(/sign-in/);
  await page.goto("/en/discover?q=nour");
  await page.evaluate(() => location.assign("/en/sign-up"));
  await expect(page).toHaveURL(/sign-up/);
  expect(await page.evaluate(() => document.referrer)).not.toContain("nour");
  expect(counters).toEqual([]);
});
