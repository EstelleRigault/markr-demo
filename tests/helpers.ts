import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { API } from "./playwright.config";

export const root = new URL("..", import.meta.url).pathname;

/** Runs a Docker Compose command against the copy being tested. */
export const compose = (...args: string[]) =>
  execFileSync("docker", ["compose", "-p", process.env.COMPOSE_PROJECT || "markr-verify", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" });

export const sample = readFileSync(new URL("./fixtures/sample_results.xml", import.meta.url));

interface Paper {
  test: string;
  student?: string | null;
  obtained?: number | string | null;
  available?: number | string | null;
  scannedOn?: string;
  first?: string;
  last?: string;
  extra?: string;
}

export function paper({ test, student = "1", obtained = 5, available = 10, scannedOn = "2017-12-04T12:12:10+11:00", first = "Jane", last = "Austen", extra = "" }: Paper): string {
  return `<mcq-test-result scanned-on="${scannedOn}">
    <first-name>${first}</first-name><last-name>${last}</last-name>
    ${student === null ? "" : `<student-number>${student}</student-number>`}
    <test-id>${test}</test-id>${extra}
    <summary-marks ${available === null ? "" : `available="${available}"`} ${obtained === null ? "" : `obtained="${obtained}"`} />
  </mcq-test-result>`;
}

export const answers = (awarded: number, available: number) =>
  Array.from({ length: available }, (_, i) => `<answer question="${i}" marks-available="1" marks-awarded="${i < awarded ? 1 : 0}">A</answer>`).join("");

export const doc = (...papers: string[]) => `<?xml version="1.0" encoding="UTF-8" ?>\n<mcq-test-results>${papers.join("\n")}</mcq-test-results>`;

export async function send(body: string | Buffer, type = "text/xml+markr") {
  const response = await fetch(`${API}/import`, { method: "POST", headers: { "Content-Type": type }, body: body as BodyInit });
  return { status: response.status, body: (await response.json()) as { imported?: number; error?: string } };
}

export async function get(path: string, init?: RequestInit) {
  const response = await fetch(API + path, init);
  return { status: response.status, body: (await response.json()) as any };
}

let next = 0;
/** A test ID nothing else is using. */
export const newId = (label = "t") => `${label}-${process.pid}-${(next += 1)}`;

/** Students 1, 2, 3… with these scores out of ten. */
export const scores = (test: string, obtained: number[], available = 10) =>
  doc(...obtained.map((value, i) => paper({ test, student: String(i + 1), obtained: value, available })));

export const file = (content: string | Buffer, name = "results.xml") => ({
  name,
  mimeType: "text/xml",
  buffer: Buffer.from(content),
});

/** Records everything that polite and assertive live regions say from page load onwards. */
export async function listen(page: Page) {
  await page.addInitScript(() => {
    const said: string[] = ((window as any).said = []);
    const selector = "[role=status],[role=alert],[role=log],[role=timer],[aria-live=polite],[aria-live=assertive]";
    new MutationObserver((changes) => {
      for (const { target, addedNodes } of changes) {
        const element = target instanceof Element ? target : target.parentElement;
        const region = element?.closest(selector) ?? [...addedNodes].find((n): n is Element => n instanceof Element && n.matches("[role=alert]"));
        const text = region?.textContent?.trim();
        if (text) said.push(text);
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  return () => page.evaluate(() => (window as any).said as string[]);
}
