"use client";

import Link from "next/link";
import { spokenScores } from "@/lib/explain";
import { percent, plural, testPath } from "@/lib/format";
import { useTally } from "@/lib/hooks";
import type { LiveTest, Snapshot } from "@/lib/types";
import { SpreadBar } from "./spread-bar";

export function CompareView({ test, limit }: { test: LiveTest; limit: number }) {
  const { tally } = useTally(limit);
  const others = (tally?.board ?? []).filter((other) => other.test_id !== test.test_id).slice(0, limit - 1);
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
                <span className="sr-only"> {spokenScores(a)}</span>
                <small className="muted" aria-hidden="true">{plural(a.count, "student")}</small>
              </span>
              <SpreadBar stats={a} />
              <b className="compare-mean" aria-hidden="true">{percent(a.mean)}</b>
            </li>
          );
        })}
      </ol>
      {tally && rows.length === 1 && <p className="muted">No other test has enough results to compare with yet.</p>}
    </section>
  );
}
