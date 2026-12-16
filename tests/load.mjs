// Measures speed with far more data than the sample. Run it with ./measure.sh.
import { chromium } from "@playwright/test";

const api = process.env.API_URL || "http://localhost:4568";
const web = process.env.WEB_URL || "http://localhost:3001";
const paper = (test, student, obtained) =>
  `<mcq-test-result scanned-on="2017-12-04T12:12:10+11:00"><first-name>Jane</first-name><last-name>Austen</last-name><student-number>${student}</student-number><test-id>${test}</test-id><summary-marks available="100" obtained="${obtained}"/></mcq-test-result>`;
const score = () => Math.round(Math.min(100, Math.max(0, 60 + (Math.random() + Math.random() + Math.random() - 1.5) * 50)));

async function send(papers) {
  const response = await fetch(`${api}/import`, { method: "POST", headers: { "Content-Type": "text/xml+markr" }, body: `<mcq-test-results>${papers.join("")}</mcq-test-results>` });
  if (!response.ok) throw new Error(await response.text());
}
const time = async (task) => {
  const start = performance.now();
  await task();
  return performance.now() - start;
};
async function typical(task, runs = 30) {
  const times = [];
  for (let i = 0; i < runs; i += 1) times.push(await time(() => task(i)));
  times.sort((a, b) => a - b);
  return `${times[Math.floor(runs / 2)].toFixed(1)} ms typical, ${times.at(-1).toFixed(1)} ms slowest of ${runs}`;
}
const read = async (path, headers) => (await fetch(api + path, { headers })).text();

const STUDENTS = 200_000;
const TESTS = 5_000;
const BATCH = 20_000;
let importing = 0;
for (let from = 0; from < STUDENTS; from += BATCH) {
  const papers = Array.from({ length: BATCH }, (_, i) => paper("big", from + i, score()));
  importing += await time(() => send(papers));
}
console.log(`Import ${STUDENTS} students for one test: ${(importing / 1000).toFixed(1)} s, or ${Math.round(STUDENTS / (importing / 1000))} records a second`);
const small = Array.from({ length: TESTS * 10 }, (_, i) => paper(`T${String(Math.floor(i / 10)).padStart(5, "0")}`, i, score()));
for (let i = 0; i < small.length; i += BATCH) await send(small.slice(i, i + BATCH));

let extra = STUDENTS;
console.log("Import 10 more papers for the big test:", await typical(() => send(Array.from({ length: 10 }, () => paper("big", (extra += 1), score())))));
const times = [];
for (let i = 0; i < 20; i += 1) {
  await send([paper("big", (extra += 1), score())]);
  times.push(await time(() => read("/results/big/aggregate")));
}
times.sort((a, b) => a - b);
console.log(`Aggregate straight after new results: ${times[10].toFixed(1)} ms typical, ${times.at(-1).toFixed(1)} ms slowest of 20`);
console.log("Aggregate when nothing is new:", await typical(() => read("/results/big/aggregate")));
console.log("Histogram when nothing is new:", await typical(() => read("/results/big/histogram")));
const etag = (await fetch(`${api}/results/big/live`)).headers.get("etag");
console.log("Dashboard check when nothing is new:", await typical(() => read("/results/big/live", { "If-None-Match": etag })));
console.log(`GET /tests with ${TESTS + 1} tests:`, await typical(() => read("/tests")));
console.log(`Tally Room totals and board with ${TESTS + 1} tests:`, await typical(() => read("/tally?limit=8")));

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${web}/tests`); // the first visit warms everything up
console.log("Tests page, time to first rows:", await typical(async () => {
  await page.goto(`${web}/tests`, { waitUntil: "commit" });
  await page.getByRole("link", { name: "Test big" }).or(page.getByRole("link", { name: "Test T00000" })).first().waitFor();
}, 10));
console.log(`Tests page, time until all ${TESTS + 1} are listed:`, await typical(async () => {
  await page.goto(`${web}/tests`, { waitUntil: "commit" });
  await page.waitForFunction((n) => document.querySelectorAll("tbody tr").length === n, TESTS + 1);
}, 5));
await browser.close();
