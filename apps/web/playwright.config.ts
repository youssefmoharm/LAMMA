import { defineConfig, devices } from "@playwright/test";

// Needs the local database and mailbox (`pnpm db:start`) and a production build.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", actionTimeout: 10_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  // The server reaches invented shops instead of the internet. See fake-stores.mjs.
  webServer: {
    command: "node --import ./tests/support/fake-stores.mjs node_modules/next/dist/bin/next start",
    env: { GOOGLE_CLIENT_ID: "test", GOOGLE_CLIENT_SECRET: "test" },
    url: "http://localhost:3000/en",
    reuseExistingServer: !process.env.CI,
  },
});
