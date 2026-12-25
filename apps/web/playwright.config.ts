import { defineConfig, devices } from "@playwright/test";

// Needs a running local Supabase (`pnpm db:start`) and a production build.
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
  webServer: { command: "pnpm start", url: "http://localhost:3000/en", reuseExistingServer: !process.env.CI },
});
