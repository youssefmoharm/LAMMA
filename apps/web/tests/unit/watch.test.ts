import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterEach, expect, it } from "vitest";

// Runs the real script against a stand-in for both the site and GitHub.
const script = path.join(import.meta.dirname, "../../../../.github/scripts/watch.mjs");
type Issue = { number: number; title: string };
let server: Server;
afterEach(() => new Promise((done) => server.close(done)));

async function watch(site: { page?: number; health?: object; failFirst?: number }, issues: Issue[] = [], env: Record<string, string> = {}) {
  const calls: { what: string; body: Record<string, unknown> }[] = [];
  let misses = site.failFirst ?? 0;
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const url = request.url!;
    if (url === "/ar") return void response.writeHead(misses-- > 0 ? 500 : site.page ?? 200).end("لَمّة");
    if (url === "/api/health") {
      calls.push({ what: "health", body: {} });
      return void response.writeHead(site.health ? 503 : 200).end(JSON.stringify(site.health ?? { database: "ok", failures: "ok" }));
    }
    if (request.method === "GET") return void response.end(JSON.stringify(issues));
    calls.push({ what: `${request.method} ${url.replace("/repos/o/r", "")}`, body: JSON.parse(body) });
    response.end(JSON.stringify({ number: 7 }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const child = spawn(process.execPath, [script], {
    env: { NODE_ENV: "test", NO_PROXY: "127.0.0.1", SITE: base, GITHUB_API_URL: base, GITHUB_REPOSITORY: "o/r", OWNER: "owner", GITHUB_TOKEN: "t", RETRY_SECONDS: "0", EVERYTHING: "true", ...env },
  });
  const code = await new Promise((done) => child.on("close", done));
  expect(code).toBe(0);
  return calls;
}
const what = (calls: { what: string }[]) => calls.map((call) => call.what);

it("stays quiet while all is well", async () => expect(what(await watch({}))).toEqual(["health"]));
it("leaves the database asleep between the hourly checks", async () =>
  expect(await watch({}, [], { EVERYTHING: "false" })).toEqual([]));
it("forgives one bad answer", async () => expect(what(await watch({ failFirst: 1 }))).toEqual(["health"]));
it("tells the owner when the site is down", async () => {
  const [alert, ...rest] = await watch({ page: 500 });
  expect(alert).toMatchObject({ what: "POST /issues", body: { title: "لَمّة: الموقع مش بيفتح", assignees: ["owner"], labels: ["site-alert"] } });
  expect(rest).toEqual([]);
});
it("tells the database and repeated failures apart", async () => {
  const database = await watch({ health: { database: "down", failures: "unknown" } });
  expect(database.at(-1)!.body.title).toContain("قاعدة البيانات");
  await new Promise((done) => server.close(done));
  const failures = await watch({ health: { database: "ok", failures: "many" } });
  expect(failures.at(-1)!.body.title).toContain("أعطال كتير");
});
it("does not repeat an open alert", async () =>
  expect(await watch({ page: 500 }, [{ number: 3, title: "لَمّة: الموقع مش بيفتح" }])).toEqual([]));
it("says when the trouble changes", async () =>
  expect(what(await watch({ page: 500 }, [{ number: 3, title: "لَمّة: أعطال كتير على الموقع" }]))).toEqual(["PATCH /issues/3", "POST /issues/3/comments"]));
it("closes the alert only after checking everything", async () =>
  expect(what(await watch({}, [{ number: 3, title: "x" }], { EVERYTHING: "false" }))).toEqual(["health", "POST /issues/3/comments", "PATCH /issues/3"]));
it("can be rehearsed", async () =>
  expect(what(await watch({}, [], { REHEARSAL: "true" }))).toEqual(["POST /issues", "PATCH /issues/7"]));
