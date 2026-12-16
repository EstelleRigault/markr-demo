import { expect, test } from "@playwright/test";
import { API } from "./playwright.config";
import { answers, doc, get, newId, paper, sample, scores, send } from "./helpers";

const aggregate = async (id: string) => (await get(`/results/${encodeURIComponent(id)}/aggregate`)).body;

test("[IMP-1] [IMP-2] [IMP-12] imports results over plain HTTP and reports how many", async () => {
  const id = newId();
  expect(await send(doc(paper({ test: id }), paper({ test: id, student: "2" })))).toEqual({ status: 200, body: { imported: 2 } });
});

test("[IMP-5] [IMP-7] [IMP-8] [AGG-1] the sample file gives the results we worked out separately", async () => {
  expect(await send(sample)).toEqual({ status: 200, body: { imported: 100 } });
  const stats = await aggregate("9863");
  expect(Object.keys(stats).sort()).toEqual(["count", "max", "mean", "min", "p25", "p50", "p75", "stddev"]);
  expect(stats).toMatchObject({ count: 81, min: 30, max: 75 });
  expect(stats.mean).toBeCloseTo(50.8025, 3);
});

test("[IMP-5] [IMP-7] keeps the highest score, whichever order scans arrive in", async () => {
  const id = newId();
  await send(doc(paper({ test: id, obtained: 4 }), paper({ test: id, obtained: 9 }), paper({ test: id, obtained: 6 })));
  expect(await aggregate(id)).toMatchObject({ count: 1, mean: 90 });
  await send(doc(paper({ test: id, obtained: 2 })));
  expect(await aggregate(id)).toMatchObject({ count: 1, mean: 90 });
  await send(doc(paper({ test: id, obtained: 10 })));
  expect(await aggregate(id)).toMatchObject({ count: 1, mean: 100 });
});

test("[IMP-6] keeps the highest available marks across rescans", async () => {
  const id = newId();
  await send(doc(paper({ test: id, obtained: 8, available: 10 })));
  await send(doc(paper({ test: id, obtained: 8, available: 20 })));
  await send(doc(paper({ test: id, obtained: 8, available: 10 })));
  expect(await aggregate(id)).toMatchObject({ count: 1, mean: 40 });
  expect((await get("/tests")).body.tests).toContainEqual({ test_id: id, student_count: 1, marks_available: 20 });
});

test("[IMP-5] student numbers keep their leading zeros", async () => {
  const id = newId();
  await send(doc(paper({ test: id, student: "0023" }), paper({ test: id, student: "23" })));
  expect(await aggregate(id)).toMatchObject({ count: 2 });
});

test("[IMP-7] many machines sending the same test at once lose nothing", async () => {
  const [a, b] = [newId(), newId()];
  const replies = await Promise.all(
    Array.from({ length: 40 }, (_, i) => {
      const ids = i % 2 ? [a, b] : [b, a];
      return send(doc(...ids.map((id) => paper({ test: id, student: String(i % 30), obtained: i % 11 }))));
    }),
  );
  expect(replies.every((reply) => reply.status === 200)).toBe(true);
  const listed = (await get("/tests")).body.tests.filter((t: any) => [a, b].includes(t.test_id));
  expect(listed.map((t: any) => t.student_count)).toEqual([30, 30]);
  expect((await aggregate(a)).count).toBe(30);
});

const broken: [string, (id: string) => string, RegExp][] = [
  ["no student number", (id) => paper({ test: id, student: null }), /Record 2 is missing its student number/],
  ["a blank student number", (id) => paper({ test: id, student: "  " }), /student number/],
  ["no test ID", () => paper({ test: "" }), /test ID/],
  ["no marks obtained", (id) => paper({ test: id, obtained: null }), /marks obtained/],
  ["no marks available", (id) => paper({ test: id, available: null }), /marks available/],
  ["no summary", (id) => paper({ test: id }).replace(/<summary-marks.*\/>/, ""), /summary marks/],
  ["more marks than possible", (id) => paper({ test: id, obtained: 25, available: 20 }), /25.*20/],
  ["negative marks", (id) => paper({ test: id, obtained: -1 }), /whole number/],
  ["part marks", (id) => paper({ test: id, obtained: "1.5" }), /whole number/],
  ["zero marks available", (id) => paper({ test: id, obtained: 0, available: 0 }), /zero/],
];
for (const [name, bad, message] of broken) {
  test(`[IMP-3] [IMP-4] rejects a whole document when one record has ${name}`, async () => {
    const id = newId();
    const reply = await send(doc(paper({ test: id }), bad(id), paper({ test: id, student: "3" })));
    expect(reply.status).toBe(400);
    expect(reply.body.error).toMatch(message);
    expect((await get(`/results/${id}/aggregate`)).status).toBe(404);
  });
}

test("[IMP-3] [IMP-10] rejects broken XML and other documents with a 400 and a reason", async () => {
  const example = '<mcq-test-results><mcq-test-result><answer question="4 marks-available="1" marks-awarded="1">AC</answer></mcq-test-result></mcq-test-results>';
  for (const body of ["", "   ", "hello", "<mcq-test-results>", example, "<other-results/>", "<mcq-test-results/>", '{"a":1}']) {
    const reply = await send(body);
    expect(reply.status, body).toBe(400);
    expect(Object.keys(reply.body)).toEqual(["error"]);
    expect(reply.body.error).toBeTruthy();
  }
  expect((await send(example)).body.error).toContain("Invalid XML format");
});

test("[IMP-1] [IMP-3] rejects other content types", async () => {
  for (const type of ["application/json", "text/xml", "text/plain"]) {
    expect((await send(doc(paper({ test: newId() })), type)).status).toBe(400);
  }
});

test("[IMP-8] [IMP-9] ignores extra fields, and missing names or scan times", async () => {
  const id = newId();
  const bare = `<mcq-test-result><colour depth="3">blue<summary-marks/></colour><student-number>7</student-number><test-id>${id}</test-id><summary-marks available="10" obtained="7" curve="2"/></mcq-test-result>`;
  expect((await send(`<mcq-test-results><printer/>${bare}</mcq-test-results>`)).body).toEqual({ imported: 1 });
  expect(await aggregate(id)).toMatchObject({ count: 1, mean: 70 });
});

test("[OPS-2] never expands XML entities, which attackers use to read files or use up memory", async () => {
  const attack = `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]>` + doc(paper({ test: newId(), student: "&a;" })).replace(/<\?xml.*\?>/, "");
  expect((await send(attack)).status).toBe(400);
});

test("[IMP-3] [OPS-2] refuses an oversized document, and still answers the sender's next request", async () => {
  const reply = await send("<mcq-test-results>" + " ".repeat(25 * 1024 * 1024));
  expect(reply).toEqual({ status: 400, body: { error: "The document is larger than 20 MB" } });
  for (let i = 0; i < 5; i += 1) expect((await send(doc(paper({ test: newId() })))).status).toBe(200);
});

test("[OPS-2] treats awkward IDs as plain text", async () => {
  const id = `a/b?'; DROP TABLE tests; -- ${newId()} é`;
  await send(doc(paper({ test: id })));
  expect(await aggregate(id)).toMatchObject({ count: 1 });
});

test("[ROB-8] accepts harmless variations in how a document is sent", async () => {
  const plain = doc(paper({ test: newId() }));
  expect((await send(plain, "text/xml+markr; charset=utf-8")).status).toBe(200);
  expect((await send(plain, "TEXT/XML+Markr")).status).toBe(200);
  expect((await send(`﻿\n  ${plain}`)).status).toBe(200);
  expect((await send(plain.replace(/\n/g, ""))).status).toBe(200);
  expect((await send(Buffer.from(plain.replace("UTF-8", "ISO-8859-1").replace("Jane", "Zoë"), "latin1"))).status).toBe(200);
});

test("[AGG-1] [AGG-2] works out every statistic as a percentage", async () => {
  const id = newId();
  await send(scores(id, [2, 4, 4, 4, 5, 5, 7, 9]));
  const stats = await aggregate(id);
  expect(stats).toMatchObject({ mean: 50, min: 20, max: 90, p25: 40, p50: 45, count: 8 });
  expect(stats.stddev).toBeCloseTo(20, 9);
  expect(stats.p75).toBeCloseTo(55, 9);
});

test("[AGG-1] matches the example in the brief", async () => {
  const id = newId();
  await send(doc(paper({ test: id, obtained: 13, available: 20 })));
  expect(await aggregate(id)).toEqual({ mean: 65, stddev: 0, min: 65, max: 65, p25: 65, p50: 65, p75: 65, count: 1 });
});

test("[AGG-3] [HIS-5] an unknown test is a 404", async () => {
  for (const path of ["aggregate", "histogram"]) {
    expect(await get(`/results/nope/${path}`)).toEqual({ status: 404, body: { error: "Not found" } });
  }
});

test("[LST-1] [LST-2] lists tests in order with only the fields asked for", async () => {
  await send(doc(...["20", "100", "3"].map((id) => paper({ test: id }))));
  const { status, body } = await get("/tests");
  expect(status).toBe(200);
  const ids = body.tests.map((t: any) => t.test_id);
  expect(ids).toEqual([...ids].sort());
  expect(Object.keys(body.tests[0]).sort()).toEqual(["marks_available", "student_count", "test_id"]);
});

test("[HIS-1] [HIS-2] [HIS-3] [HIS-4] always returns ten bins, with boundaries in the higher bin and 100% in the last", async () => {
  const id = newId();
  await send(scores(id, [0, 1, 7, 9, 10]));
  const { body } = await get(`/results/${id}/histogram`);
  expect(body.total).toBe(5);
  expect(body.bins).toEqual([1, 1, 0, 0, 0, 0, 0, 1, 0, 2].map((count, i) => ({ lower_pct: i * 10, upper_pct: i * 10 + 10, count })));
});

test("[CHK-1] [CHK-2] [CHK-3] [CHK-4] flags summary marks that don't add up, without changing the result", async () => {
  const id = newId();
  const body = doc(
    paper({ test: id, student: "1", obtained: 5, extra: answers(5, 10) }),
    paper({ test: id, student: "2", obtained: 9, extra: answers(6, 10) }),
    paper({ test: id, student: "3", obtained: 4 }),
    paper({ test: id, student: "4", obtained: 4, extra: '<answer question="1">A</answer>' }),
  );
  for (let i = 0; i < 2; i += 1) {
    expect(await send(body)).toEqual({ status: 200, body: { imported: 4 } });
    const totals = (await get("/scans/summary")).body.tests.find((t: any) => t.test_id === id);
    expect(totals).toEqual({ test_id: id, marks_available: 10, scans: 4, students: 4, merged: 0, differs: 1, unchecked: 2 });
  }
  expect(await aggregate(id)).toMatchObject({ max: 90, count: 4 });
});

test("[TAL-1] [TAL-4] the tally counts everything, but lists no group small enough to identify someone", async () => {
  const id = newId("few");
  const tally = async () => (await get("/tally?limit=50")).body;
  const before = await tally();
  await send(scores(id, [5, 6, 7, 8]));
  const small = await tally();
  expect(small.results).toBeGreaterThanOrEqual(before.results + 4);
  expect(small.last_minute).toBeGreaterThanOrEqual(4);
  expect(small.board.map((t: any) => t.test_id)).not.toContain(id);
  await send(scores(id, [5, 6, 7, 8, 9]));
  expect((await tally()).board).toContainEqual(expect.objectContaining({ test_id: id, last_minute: 5, aggregate: expect.objectContaining({ count: 5, mean: 70 }) }));
});

test("[TAL-7] the full list comes in pages, in number order, without repeats or gaps", async () => {
  const page = async (n: number) => (await get(`/tally?limit=3&page=${n}`)).body;
  const stem = String(Date.now()).slice(-7); // longer than other test IDs, so these stay together
  for (const id of [`9${stem}`, `10${stem}`, `11${stem}`]) await send(scores(id, [5, 6, 7, 8, 9]));
  await expect(async () => {
    const { listed } = await page(1);
    const pages = await Promise.all(Array.from({ length: Math.ceil(listed / 3) }, (_, i) => page(i + 1)));
    const ids = pages.flatMap((p) => p.board.map((t: any) => t.test_id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => id.endsWith(stem))).toEqual([`9${stem}`, `10${stem}`, `11${stem}`]);
  }).toPass();
  expect((await page(99999)).board).toEqual([]);
});

test("[OPS-3] [CHK-6] publishes metrics, including the summary check", async () => {
  const text = await (await fetch(`${API}/metrics`)).text();
  expect(text).toMatch(/markr_records_imported_total\{summary_check="differs"\} \d+/);
  expect(text).toMatch(/markr_request_duration_seconds_bucket/);
  expect((await get("/healthz")).body).toEqual({ status: "ok" });
});

test("[OPS-4] usage counts only the names we know", async () => {
  const count = async (body: unknown) =>
    (await fetch(`${API}/usage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status;
  expect(await count({ event: "clicked", name: "made-up" })).toBe(204);
  expect(await count(null)).toBe(204);
  expect(await (await fetch(`${API}/metrics`)).text()).not.toContain("made-up");
});

test("[REV-1] student details need the passcode, even when calling the API directly", async () => {
  const search = (headers: Record<string, string>) => get("/scans/search", { method: "POST", headers });
  expect((await search({})).status).toBe(401);
  expect((await search({ Authorization: "Bearer wrong" })).status).toBe(401);
  expect((await search({ Authorization: "Bearer vicumbria-demo" })).status).toBe(200);
});

test("[OPS-1] a dashboard that's up to date gets a tiny reply", async () => {
  const id = newId();
  await send(scores(id, [5, 6]));
  const first = await fetch(`${API}/results/${id}/live`);
  const again = await fetch(`${API}/results/${id}/live`, { headers: { "If-None-Match": first.headers.get("etag")! } });
  expect(again.status).toBe(304);
  await send(scores(id, [5, 6, 7]));
  const changed = await fetch(`${API}/results/${id}/live`, { headers: { "If-None-Match": first.headers.get("etag")! } });
  expect(changed.status).toBe(200);
});
