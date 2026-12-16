import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { get, newId, scores, send } from "./helpers";

const root = new URL("..", import.meta.url).pathname;
const project = process.env.COMPOSE_PROJECT || "markr-verify";
const compose = (...args: string[]) => execFileSync("docker", ["compose", "-p", project, ...args], { cwd: root, stdio: "pipe" });

test.describe.configure({ mode: "serial" });

test("[IMP-11] results survive the power going out", async () => {
  test.setTimeout(120_000);
  const id = newId("survivor");
  await send(scores(id, [5, 6, 7]));
  compose("kill"); // no chance to tidy up, like an instance disappearing
  compose("up", "-d", "--wait");
  expect((await get(`/results/${id}/aggregate`)).body).toMatchObject({ count: 3, mean: 60 });
});

test("[ROB-3] [IMP-3] the API outlives its database and recovers by itself", async ({ page }) => {
  test.setTimeout(120_000);
  const id = newId("outage");
  await send(scores(id, [5]));
  await page.goto(`/tests/${id}`);
  compose("stop", "database");
  const refused = await send(scores(id, [5, 6]));
  expect(refused).toEqual({ status: 400, body: { error: "The results could not be saved" } });
  await expect(page.getByText("Connection lost.")).toBeVisible({ timeout: 20_000 });
  compose("start", "database");
  await expect(async () => expect((await send(scores(id, [5, 6]))).status).toBe(200)).toPass({ timeout: 30_000 });
  await expect(page.getByRole("group", { name: /count/i })).toContainText("2", { timeout: 15_000 });
  await expect(page.getByText("Connection lost.")).toHaveCount(0);
});
