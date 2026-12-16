"use client";

import Link from "next/link";
import { memo, startTransition, useDeferredValue, useMemo, useRef, useState } from "react";
import { byTestId, plural, testPath, whole } from "@/lib/format";
import { usePolling } from "@/lib/hooks";
import type { TestSummary } from "@/lib/types";
import { PresenterBar } from "./presenter";

export function TestList({ first, total }: { first: TestSummary[]; total: number }) {
  const [tests, setTests] = useState(first);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());
  const lastReply = useRef("");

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
    <>
      <div className="page">
        <div className="page-head">
          <div>
            <h1>Tests</h1>
            {!query && <p className="lede">{plural(count, "test")} with results. Choose one to watch it live.</p>}
            {/* Always on the page, so screen readers notice it fill. */}
            <p className="lede" aria-live="polite">{query && `${whole(shown.length)} of ${plural(count, "test")} match.`}</p>
          </div>
          <div className="tests-find">
            <label htmlFor="find">Find a test</label>
            <input id="find" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Part of a test ID" />
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="no-match">No test ID contains &ldquo;{search.trim()}&rdquo;.</p>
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
      <PresenterBar page="tests" />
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
      <td className="muted">{plural(test.scans, "scan")}{test.merged > 0 && `, ${whole(test.merged)} merged`}</td>
    </tr>
  );
}, sameTest);
