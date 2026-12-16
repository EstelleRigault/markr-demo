"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { SMALL_GROUP, percent, plural, testPath } from "@/lib/format";
import { usePolling } from "@/lib/hooks";
import type { LiveTest, Snapshot } from "@/lib/types";


export function CompareView({ test, limit }: { test: LiveTest; limit: number }) {
  const [others, setOthers] = useState<Snapshot[] | null>(null);

  usePolling(async (signal) => {
    const response = await fetch(`/api/tests/overview?limit=30`, { cache: "no-cache", signal });
    if (response.ok) setOthers(((await response.json()) as { tests: Snapshot[] }).tests);
  }, 4000, true);

  // A test with only a few results would put individual students' marks on the big screen.
  const safe = (others ?? []).filter((other) => other.test_id !== test.test_id && other.aggregate.count >= SMALL_GROUP);
  const rows = [test as Snapshot, ...safe.slice(0, limit - 1)]
    .sort((a, b) => b.aggregate.mean - a.aggregate.mean);

  return (
    <section className="compare" aria-labelledby="compare-heading">
      <div className="compare-head">
        <h2 id="compare-heading">Test {test.test_id} beside the most recently updated tests</h2>
        <p className="muted">Highest average first. Tests differ in difficulty, so a lower average isn&apos;t a worse result.</p>
      </div>
      <ol>
        {rows.map((row) => {
          const a = row.aggregate;
          const current = row.test_id === test.test_id;
          return (
            <li key={row.test_id} data-current={current || undefined}>
              <span className="compare-name">
                {current ? <strong>Test {row.test_id}</strong> : <Link href={testPath(row.test_id)}>Test {row.test_id}</Link>}
                <small className="muted">{plural(a.count, "student")}</small>
              </span>
              <span
                className="compare-range"
                role="img"
                aria-label={`Middle half scored ${percent(a.p25)} to ${percent(a.p75)}, from a full range of ${percent(a.min)} to ${percent(a.max)}`}
                style={{ "--min": a.min, "--p25": a.p25, "--p75": a.p75, "--max": a.max, "--mean": a.mean } as CSSProperties}
              >
                <i className="range-line" />
                <i className="range-box" />
                <i className="range-mean" />
              </span>
              <b className="compare-mean"><span className="sr-only">Average </span>{percent(a.mean)}</b>
            </li>
          );
        })}
      </ol>
      {others && rows.length === 1 && <p className="muted">No other test has enough results to compare with yet.</p>}
    </section>
  );
}
