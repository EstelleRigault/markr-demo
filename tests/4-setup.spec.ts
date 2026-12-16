import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { answers, doc, newId, paper, scores, send } from "./helpers";

const root = new URL("..", import.meta.url).pathname;
const project = process.env.COMPOSE_PROJECT || "markr-verify";
const compose = (...args: string[]) => execFileSync("docker", ["compose", "-p", project, ...args], { cwd: root, encoding: "utf8" });

test("[RUN-1] [RUN-2] [RUN-3] [RUN-4] [ROB-1] [ROB-4] [ROB-5] Compose uses the brief's ports and needs nothing from the host", () => {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME };
  const config = JSON.parse(execFileSync("docker", ["compose", "--env-file", "/dev/null", "config", "--format", "json"], { cwd: root, encoding: "utf8", env }));
  const ports = (name: string) => (config.services[name].ports ?? []).map((port: any) => `${port.published}:${port.target}`);
  expect(ports("frontend")).toEqual(["3000:3000"]);
  expect(ports("backend")).toEqual(["4567:4567"]);
  expect(ports("database")).toEqual([]);
  expect(Object.keys(config.services).sort()).toEqual(["backend", "database", "frontend"]);
  for (const service of Object.values<any>(config.services)) {
    expect(service.restart).toBe("unless-stopped");
    expect((service.volumes ?? []).every((volume: any) => volume.type === "volume")).toBe(true);
  }
  expect(readFileSync(`${root}/.gitattributes`, "utf8")).toContain("eol=lf");
});

test("[ROB-6] pages load nothing from other websites", async ({ page }) => {
  const id = newId();
  await send(scores(id, [5, 6]));
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  for (const path of ["/", "/tests", `/tests/${id}`, "/review"]) await page.goto(path, { waitUntil: "networkidle" }).catch(() => undefined);
  expect(hosts.size).toBe(1);
});

test("[ROB-7] the website works from another address, and from inside another container", async ({ browser }) => {
  const id = newId();
  await send(scores(id, [5]));
  const page = await browser.newPage();
  await page.goto(`${process.env.WEB_URL || "http://localhost:3001"}/tests/${id}`.replace("localhost", "127.0.0.1"));
  await send(scores(id, [5, 6]));
  await expect(page.getByRole("group", { name: /count/i })).toContainText("2");
  await page.close();
  expect(compose("exec", "-T", "backend", "wget", "-qO-", `http://frontend:3000/tests/${id}`)).toContain(id);
});

test("[CHK-5] [REV-6] logs mention differences but never student details", async () => {
  const id = newId("log");
  await send(doc(paper({ test: id, student: "55501234", last: "Secretname", obtained: 9, extra: answers(6, 10) })));
  await send(doc(paper({ test: id, student: "55501234", last: "Secretname", obtained: 99 })));
  await fetch(`${process.env.API_URL || "http://localhost:4568"}/scans/search`, {
    method: "POST",
    headers: { Authorization: "Bearer vicumbria-demo", "Content-Type": "application/json" },
    body: JSON.stringify({ query: "55501234" }),
  });
  const logs = compose("logs", "backend", "frontend");
  expect(logs).toMatch(new RegExp(`"test_id":"${id}","count":1.*summary marks differ`));
  expect(logs).not.toContain("55501234");
  expect(logs).not.toContain("Secretname");
});
