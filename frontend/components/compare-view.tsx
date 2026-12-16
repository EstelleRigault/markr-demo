"use client";

import Link from "next/link";
import { percent, plural, span, testPath } from "@/lib/format";
import { useRecentTests } from "@/lib/hooks";
import type { LiveTest, Snapshot } from "@/lib/types";

export function CompareView({ test, limit }: { test: LiveTest; limit: number }) {
  const recent = useRecentTests(limit);
  const others = (recent ?? []).filter((other) => other.test_id !== test.test_id).slice(0, limit - 1);
  const rows: Snapshot[] = [test, ...others].sort((a, b) => b.aggregate.mean - a.aggregate.mean);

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
              >
                <i className="range-line" style={span(a.min, a.max)} />
                <i className="range-box" style={span(a.p25, a.p75)} />
                <i className="range-mean" style={{ left: `${a.mean}%` }} />
              </span>
              <b className="compare-mean"><span className="sr-only">Average </span>{percent(a.mean)}</b>
            </li>
          );
        })}
      </ol>
      {recent && rows.length === 1 && <p className="muted">No other test has enough results to compare with yet.</p>}
    </section>
  );
}
