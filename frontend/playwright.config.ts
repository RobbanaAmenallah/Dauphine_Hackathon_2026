import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. They expect the backend (in-memory demo store) and the frontend to be running:
 *   E2E_BASE_URL  (default http://127.0.0.1:3100)  — Next.js app
 *   E2E_API_URL   (default http://127.0.0.1:8001)  — FastAPI backend, the same one NEXT_PUBLIC_API_URL points to
 * See .claude/launch.json ("backend-qa" / "frontend-qa") or the README for the commands.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
