import "dotenv/config";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { generateVAPIDKeys } from "web-push";

/**
 * Runs against a production build and its own throwaway database, on a fixed day.
 * The database is E2E_DATABASE_URL, or your DATABASE_URL with "_test" added to the name.
 */
const tmp = path.join(__dirname, "tests/e2e/.tmp");
const url = new URL(process.env.E2E_DATABASE_URL || process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:5432/dayroll");
if (!url.pathname.endsWith("_test")) url.pathname += "_test";

const port = 3100;
// Workers load this file again, so the password must come from the first run.
process.env.E2E_PASSWORD ??= randomBytes(12).toString("base64url");
process.env.E2E_TMP = tmp;

const vapid = generateVAPIDKeys();

const env = {
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  DATABASE_URL: url.href,
  BETTER_AUTH_URL: `http://localhost:${port}`,
  BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
  CRON_SECRET: randomBytes(24).toString("base64url"),
  EMAIL_TRANSPORT: "log",
  DAYROLL_CLOCK_FILE: path.join(tmp, "clock.txt"),
  DAYROLL_OUTBOX: path.join(tmp, "outbox.jsonl"),
  SEED_NOW: "2026-12-01T09:00:00+05:30",
  SEED_ADMIN_EMAIL: "owner@dayroll.test",
  SEED_ADMIN_PASSWORD: process.env.E2E_PASSWORD,
  SEED_DEMO_PASSWORD: process.env.E2E_PASSWORD,
};

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: env.BETTER_AUTH_URL,
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined },
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 } } }],
  webServer: {
    command: `npx tsx tests/e2e/prepare.ts && npx next start -p ${port}`,
    url: `${env.BETTER_AUTH_URL}/api/health`,
    timeout: 120_000,
    env,
  },
});
