"use client";

import Link from "next/link";
import { memo, startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { middleHalf } from "@/lib/explain";
import { SMALL_GROUP, byTestId, percent, plural, testPath, whole } from "@/lib/format";
import { usePolling } from "@/lib/hooks";
import type { Snapshot, TestSummary } from "@/lib/types";
import { MiniHistogram } from "./mini-histogram";
import { ToCheck } from "./to-check";

export function TestList({ first, total }: { first: TestSummary[]; total: number }) {
  const [tests, setTests] = useState(first);
  const [detailed, setDetailed] = useState(false);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());
  const lastReply = useRef("");

  useEffect(() => {
    setDetailed(localStorage.getItem("tests-view") === "detailed");
  }, []);

  // The first rows arrive with the page. The rest follow straight away, then stay up to date.
  usePolling(async (signal) => {
    const response = await fetch("/api/scans/summary", { cache: "no-store", signal });
    const reply = await response.text();
    if (!response.ok || reply === lastReply.current) return;
    lastReply.current = reply;
    const next = (JSON.parse(reply) as { tests: TestSummary[] }).tests;
    startTransition(() => setTests(next.sort(byTestId)));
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
          {(["List", "Detailed"] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={detailed === (name === "Detailed")}
              onClick={() => {
                setDetailed(name === "Detailed");
                localStorage.setItem("tests-view", name.toLowerCase());
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="no-match">No test ID contains &ldquo;{search.trim()}&rdquo;.</p>
      ) : detailed ? (
        <ul className="cards">
          {shown.map((test) => <Card key={test.test_id} test={test} />)}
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
            {shown.map((test) => <Row key={test.test_id} test={test} />)}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ScanNote({ test }: { test: TestSummary }) {
  return (
    <>
      <span>{plural(test.scans, "scan")}{test.merged > 0 && `, ${whole(test.merged)} merged`}</span>
      <ToCheck testId={test.test_id} count={test.differs} />
    </>
  );
}

// Redraw a test only when it has had new scans, which matters with thousands of them.
const sameTest = (a: { test: TestSummary }, b: { test: TestSummary }) =>
  a.test.test_id === b.test.test_id && a.test.scans === b.test.scans;

const Row = memo(function Row({ test }: { test: TestSummary }) {
  return (
    <tr>
      <th scope="row">
        {/* Fetching every linked page ahead of time would swamp a long list. */}
        <Link href={testPath(test.test_id)} prefetch={false}>Test {test.test_id}</Link>
      </th>
      <td>{whole(test.students)}</td>
      <td>{whole(test.marks_available)}</td>
      <td className="muted"><ScanNote test={test} /></td>
    </tr>
  );
}, sameTest);

const Card = memo(function Card({ test }: { test: TestSummary }) {
  const ref = useRef<HTMLLIElement>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const small = test.students < SMALL_GROUP;

  useEffect(() => {
    if (small) return;
    // Ask for a card's results only once it's about to be seen.
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const response = await fetch(`/api/tests/overview?id=${encodeURIComponent(test.test_id)}`).catch(() => null);
        if (response?.ok) setSnapshot((await response.json()).tests[0] ?? null);
      },
      { rootMargin: "300px" },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [test.test_id, test.scans, small]);

  return (
    <li className="card" ref={ref}>
      <h2><Link href={testPath(test.test_id)} prefetch={false}>Test {test.test_id}</Link></h2>
      <p className="card-mean">
        {small && <span className="muted">Too few results to show without identifying someone</span>}
        {snapshot && <><b>{percent(snapshot.aggregate.mean)}</b> average</>}
      </p>
      <MiniHistogram
        bins={snapshot?.histogram.bins}
        label={snapshot ? middleHalf(snapshot.aggregate) : small ? "Scores hidden" : "Scores still to load"}
      />
      <p className="mini-axis" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></p>
      <p>{plural(test.students, "student")}, out of {plural(test.marks_available, "mark")}</p>
      <p className="muted card-scans"><ScanNote test={test} /></p>
    </li>
  );
}, sameTest);
