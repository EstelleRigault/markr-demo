import { expect, test } from "@playwright/test";
import { get } from "./helpers";

test("[LST-3] [DSH-12] a new system has no tests, and says so with a 200", async () => {
  expect(await get("/tests")).toEqual({ status: 200, body: { tests: [] } });
});

test("[TAL-1] the Tally Room explains that it's empty", async ({ page }) => {
  await page.goto("/tally-room");
  await expect(page.getByRole("heading", { level: 1, name: "Tally Room" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Waiting for the first results" })).toBeVisible();
  // There's nothing to switch between yet.
  await expect(page.getByRole("group", { name: "Show" })).toBeHidden();
  // The button once stretched to fill the board.
  const button = await page.getByRole("main").getByRole("link", { name: "Upload exam results" }).boundingBox();
  expect(button!.height).toBeLessThan(60);
});

test("[REV-2] the review page says there are no scans yet, not that a search failed", async ({ page }) => {
  await page.goto("/review");
  await page.getByLabel("Staff passcode").fill("vicumbria-demo");
  await page.getByRole("button", { name: "Open review" }).click();
  await expect(page.getByText("No scans yet.")).toBeVisible();
  await page.getByLabel("Test ID").fill("1234");
  await expect(page.getByText("No scans match.")).toBeVisible();
});

test("[TST-4] the tests page explains that it's empty and links to the upload page", async ({ page }) => {
  await page.goto("/tests");
  await expect(page.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: /upload/i }).click();
  await expect(page).toHaveURL(/\/$/);
});
