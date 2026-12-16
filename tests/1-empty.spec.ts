import { expect, test } from "@playwright/test";
import { get } from "./helpers";

test("[LST-3] [DSH-12] a new system has no tests, and says so with a 200", async () => {
  expect(await get("/tests")).toEqual({ status: 200, body: { tests: [] } });
});

test("[TST-4] the tests page explains that it's empty and links to the upload page", async ({ page }) => {
  await page.goto("/tests");
  await expect(page.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: /upload/i }).click();
  await expect(page).toHaveURL(/\/$/);
});
