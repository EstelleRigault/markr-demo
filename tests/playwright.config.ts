import { defineConfig } from "@playwright/test";

export const API = process.env.API_URL || "http://localhost:4568";
export const WEB = process.env.WEB_URL || "http://localhost:3001";

export default defineConfig({
  testDir: ".",
  outputDir: "test-results/files",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: { baseURL: WEB, screenshot: "only-on-failure" },
  projects: [
    // An empty system can only be checked before anything is imported,
    // and restarting it would upset every other test.
    { name: "empty", testMatch: "1-empty.spec.ts" },
    { name: "main", testMatch: /[234]-.*\.spec\.ts/, dependencies: ["empty"] },
    { name: "restart", testMatch: "5-restart.spec.ts", dependencies: ["main"] },
  ],
});
