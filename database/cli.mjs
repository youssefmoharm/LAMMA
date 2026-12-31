// Everything LAMMA's database needs from a terminal: `pnpm db:<command>`.
//
// Works on the local server unless DATABASE_OWNER_URL names another one. The
// owner's address is for this file only. The app never gets it.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { generateTypes } from "./generate-types.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => readFileSync(here(path), "utf8");
const localOwner = "postgresql://lamma_owner:local-only@127.0.0.1:54322/lamma";
const ownerUrl = process.env.DATABASE_OWNER_URL || localOwner;
const isLocal = ["127.0.0.1", "localhost"].includes(new URL(ownerUrl).hostname);

class Refusal extends Error {}
const localOnly = (what) => {
  if (!isLocal) throw new Refusal(`${what} is for the local database only. DATABASE_OWNER_URL points at another server.`);
};
const compose = (...args) => execFileSync("docker", ["compose", "-f", here("compose.yaml"), ...args], { stdio: "inherit" });

async function connected(work) {
  const client = new pg.Client({ connectionString: ownerUrl, application_name: "lamma-cli" });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function inTransaction(client, work) {
  await client.query("begin");
  try {
    const result = await work();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

/** Runs what has not run here yet, in order, each file as a whole or not at all. */
async function migrate(client) {
  // One at a time, or two deployments could run the same file.
  await client.query("select pg_advisory_lock(hashtext('lamma migrations'))");
  await client.query(`
    create schema if not exists migrations;
    create table if not exists migrations.applied (
      name text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )`);
  const { rows } = await client.query("select name, checksum from migrations.applied");
  const applied = new Map(rows.map((row) => [row.name, row.checksum]));
  for (const name of readdirSync(here("migrations")).filter((file) => file.endsWith(".sql")).sort()) {
    const sql = read(`migrations/${name}`);
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (applied.has(name)) {
      if (applied.get(name) !== checksum) {
        throw new Refusal(`${name} has changed since it ran here. Put it back and write a new file instead${isLocal ? ", or start again with `pnpm db:reset`" : ""}.`);
      }
      continue;
    }
    await inTransaction(client, async () => {
      await client.query(sql);
      await client.query("insert into migrations.applied (name, checksum) values ($1, $2)", [name, checksum]);
    }).catch((error) => {
      throw new Refusal(`${name}: ${error.message}${where(sql, error)}`);
    });
    console.log(`Applied ${name}`);
  }
  return applied.size === 0;
}

const where = (sql, { position }) => (position ? ` (line ${sql.slice(0, Number(position)).split("\n").length})` : "");

/** Lets the app log in, with a password only this command has seen. */
async function setAppPassword(client, password) {
  await client.query(`alter role lamma_app login password ${client.escapeLiteral(password)}`);
}

/** A fresh local database gets the sample shop, and the login that .env.example names. */
async function addSample(client) {
  await inTransaction(client, () => client.query(read("seed.sql")));
  await setAppPassword(client, new URL(exampleSettings().get("DATABASE_URL")).password);
  console.log("Added the sample shop. Sign in as admin@lamma.test with the password local-admin-only.");
}

const settings = (text) => new Map([...text.matchAll(/^([A-Z_]+)=(.*)$/gm)].map(([, name, value]) => [name, value]));
const exampleSettings = () => settings(read("../apps/web/.env.example"));

/** Adds the settings that are missing from .env.local, and leaves the rest alone. */
function fillSettings() {
  const file = here("../apps/web/.env.local");
  const present = settings(existsSync(file) ? readFileSync(file, "utf8") : "");
  const missing = [...exampleSettings()].filter(([name]) => !present.has(name));
  if (missing.length === 0) return;
  const lines = missing.map(([name, value]) => `${name}=${name === "AUTH_SECRET" ? randomBytes(32).toString("base64url") : value}`);
  appendFileSync(file, `${present.size > 0 ? "\n" : ""}${lines.join("\n")}\n`);
  console.log(`Added ${missing.map(([name]) => name).join(", ")} to apps/web/.env.local.`);
}

async function test() {
  localOnly("Testing");
  let failures = 0;
  for (const name of readdirSync(here("tests")).filter((file) => file.endsWith(".test.sql")).sort()) {
    await connected(async (client) => {
      let passed = 0;
      client.on("notice", ({ message }) => {
        if (message.startsWith("ok ")) passed += 1;
        else if (message.startsWith("not ok ")) {
          failures += 1;
          console.error(`${name}: ${message}`);
        }
      });
      const sql = read(`tests/${name}`);
      await client.query("begin");
      try {
        await client.query(read("tests/tap.sql"));
        await client.query("grant lamma_visitor, lamma_shopper, lamma_keeper, lamma_app to current_user with inherit false, set true");
        await client.query("set local search_path = public, tap");
        await client.query(sql);
      } catch (error) {
        failures += 1;
        console.error(`${name}: stopped after ${passed} checks: ${error.message}${where(sql, error)}`);
      }
      // Nothing a test does is kept.
      await client.query("rollback");
      console.log(`${name}: ${passed} passed`);
    });
  }
  if (failures > 0) throw new Refusal(`${failures} failed.`);
}

const commands = {
  async start() {
    localOnly("Starting");
    compose("up", "--detach", "--wait");
    fillSettings();
    await connected(async (client) => {
      if (await migrate(client)) await addSample(client);
    });
    console.log("Ready. Emails arrive at http://localhost:54324.");
  },
  stop: () => compose("stop"),
  migrate: () => connected(migrate),
  async reset() {
    localOnly("Resetting");
    await connected(async (client) => {
      await client.query("drop schema if exists public, private, extensions, accounts, migrations cascade");
      await client.query("create schema public");
      await migrate(client);
      await addSample(client);
    });
  },
  test,
  async types() {
    localOnly("Reading types");
    const text = await connected(generateTypes);
    if (!process.argv.includes("--check")) writeFileSync(here("types.ts"), text);
    else if (text !== read("types.ts")) throw new Refusal("database/types.ts is out of date. Run `pnpm db:types`.");
  },
  /** For a hosted database. Prints the address to give the app. */
  async "app-login"() {
    const password = randomBytes(24).toString("base64url");
    await connected((client) => setAppPassword(client, password));
    const url = new URL(ownerUrl);
    url.username = "lamma_app";
    url.password = password;
    // Neon: the app shares pooled connections and checks the certificate.
    if (url.hostname.endsWith(".neon.tech")) {
      const [endpoint, ...rest] = url.hostname.split(".");
      url.hostname = [`${endpoint.replace(/-pooler$/, "")}-pooler`, ...rest].join(".");
      url.search = "?sslmode=verify-full";
    }
    console.log(`DATABASE_URL=${url}`);
  },
};

const command = commands[process.argv[2]];
if (!command) {
  console.error(`Use one of: ${Object.keys(commands).join(", ")}`);
  process.exit(1);
}
try {
  await command();
} catch (error) {
  console.error(error instanceof Refusal ? error.message : error);
  process.exit(1);
}
