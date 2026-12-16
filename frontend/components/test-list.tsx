"use client";

import Link from "next/link";
import { memo, startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { SMALL_GROUP, byTestId, percent, plural, testPath, whole } from "@/lib/format";
import { usePolling } from "@/lib/hooks";
import type { ScanTotals, Snapshot, TestSummary } from "@/lib/types";

type Totals = Map<string, ScanTotals>;

export function TestList({ first, total }: { first: TestSummary[]; total: number }) {
  const [tests, setTests] = useState(first);
  const [totals, setTotals] = useState<Totals>(new Map());
  const [detailed, setDetailed] = useState(false);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());
  const lastList = useRef("");
  const lastTotals = useRef("");

  useEffect(() => {
    setDetailed(localStorage.getItem("tests-view") === "detailed");
  }, []);

  // The list arrives with the page. Anything it was missing, and the scan counts, follow.
  usePolling(async (signal) => {
    const [list, scans] = await Promise.all(
      ["/api/tests", "/api/scans/summary"].map((path) => fetch(path, { cache: "no-store", signal }).then((r) => (r.ok ? r.text() : ""))),
    );
    startTransition(() => {
      if (list && list !== lastList.current) {
        lastList.current = list;
        const next = (JSON.parse(list) as { tests: TestSummary[] }).tests;
        setTests(next.sort((a, b) => byTestId(a.test_id, b.test_id)));
      }
      if (scans && scans !== lastTotals.current) {
        lastTotals.current = scans;
        const next = (JSON.parse(scans) as { tests: (ScanTotals & { test_id: string })[] }).tests;
        setTotals(new Map(next.map((item) => [item.test_id, item])));
      }
    });
  }, 5000, true);

  const shown = useMemo(
    () => (query ? tests.filter((test) => test.test_id.toLowerCase().includes(query)) : tests),
    [tests, query],
  );
  const count = Math.max(total, tests.length);

  if (count === 0) {
    return (
      <div className="page">
        <h1>Tests</h1>
        <div className="empty">
          <p className="lede">No results have come in yet. Tests appear here as soon as the first file is uploaded.</p>
          <Link className="button-link" href="/">Upload exam results</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Tests</h1>
      <p className="lede">{plural(count, "test")} with results. Choose one to watch it live.</p>
      <div className="tests-tools">
        <div>
          <label htmlFor="find">Find a test</label>
          <input id="find" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Part of a test ID" />
        </div>
        <div className="switch" role="group" aria-label="Layout">
          {(["List", "Detailed"] as const).map((name) => {
            const on = detailed === (name === "Detailed");
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setDetailed(name === "Detailed");
                  localStorage.setItem("tests-view", name.toLowerCase());
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="no-match">No test ID contains &ldquo;{search.trim()}&rdquo;.</p>
      ) : detailed ? (
        <ul className="cards">
          {shown.map((test) => <Card key={test.test_id} test={test} totals={totals.get(test.test_id)} />)}
        </ul>
      ) : (
        <table className="tests-table">
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col">Students</th>
              <th scope="col">Marks available</th>
              <th scope="col">Scans</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((test) => <Row key={test.test_id} test={test} totals={totals.get(test.test_id)} />)}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ScanNote({ totals }: { totals?: ScanTotals }) {
  if (!totals) return null;
  return (
    <>
      <span>{plural(totals.scans, "scan")}{totals.merged > 0 && `, ${whole(totals.merged)} merged`}</span>
      {totals.differs > 0 && <b className="to-check">{plural(totals.differs, "scan")} to check</b>}
    </>
  );
}

interface ItemProps {
  test: TestSummary;
  totals?: ScanTotals;
}

// Redraw a row only when its own numbers change, which matters with thousands of them.
const sameItem = (a: ItemProps, b: ItemProps) =>
  a.test.test_id === b.test.test_id &&
  a.test.student_count === b.test.student_count &&
  a.test.marks_available === b.test.marks_available &&
  a.totals?.scans === b.totals?.scans &&
  a.totals?.students === b.totals?.students &&
  a.totals?.differs === b.totals?.differs;

const Row = memo(function Row({ test, totals }: ItemProps) {
  return (
    <tr>
      <th scope="row">
        {/* Fetching every linked page ahead of time would swamp a long list. */}
        <Link href={testPath(test.test_id)} prefetch={false}>Test {test.test_id}</Link>
      </th>
      <td>{whole(test.student_count)}</td>
      <td>{whole(test.marks_available)}</td>
      <td className="muted"><ScanNote totals={totals} /></td>
    </tr>
  );
}, sameItem);

const Card = memo(function Card({ test, totals }: ItemProps) {
  const ref = useRef<HTMLLIElement>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    // Ask for a card's results only once it's about to be seen.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        void overview(test.test_id).then((result) => result && setSnapshot(result));
      },
      { rootMargin: "300px" },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [test.test_id, test.student_count, totals?.scans]);

  const small = test.student_count < SMALL_GROUP;
  const a = small ? undefined : snapshot?.aggregate;
  const bins = (!small && snapshot?.histogram.bins) || Array.from({ length: 10 }, (_, i) => ({ lower_pct: i * 10, upper_pct: i * 10 + 10, count: 0 }));
  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  return (
    <li className="card" ref={ref}>
      <h2><Link href={testPath(test.test_id)} prefetch={false}>Test {test.test_id}</Link></h2>
      <p className="card-mean">
        {a ? <><b>{percent(a.mean)}</b> average</> : small && <span className="muted">Too few results to show without identifying someone</span>}
      </p>
      <div
        className="mini"
        role="img"
        aria-label={a ? `Most students scored between ${percent(a.p25)} and ${percent(a.p75)}` : small ? "Scores hidden" : "Scores still to load"}
      >
        {bins.map((bin) => <i key={bin.lower_pct}><b style={{ transform: `scaleY(${bin.count / tallest})` }} /></i>)}
      </div>
      <p className="mini-axis" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></p>
      <p>{plural(test.student_count, "student")}, out of {plural(test.marks_available, "mark")}</p>
      <p className="muted card-scans"><ScanNote totals={totals} /></p>
    </li>
  );
}, sameItem);

// Cards that come into view together share one request.
let waiting: Map<string, ((snapshot: Snapshot | undefined) => void)[]> | null = null;

function overview(testId: string): Promise<Snapshot | undefined> {
  return new Promise((resolve) => {
    if (!waiting) {
      const batch = (waiting = new Map());
      setTimeout(async () => {
        waiting = null;
        const ids = [...batch.keys()];
        for (let i = 0; i < ids.length; i += 50) {
          const group = ids.slice(i, i + 50);
          const found = await fetch(`/api/tests/overview?${new URLSearchParams(group.map((id) => ["ids", id]))}`)
            .then((r) => r.json() as Promise<{ tests: Snapshot[] }>)
            .catch(() => ({ tests: [] }));
          const byId = new Map(found.tests?.map((item) => [item.test_id, item]));
          for (const id of group) for (const done of batch.get(id)!) done(byId.get(id));
        }
      }, 30);
    }
    waiting.set(testId, [...(waiting.get(testId) ?? []), resolve]);
  });
}
