"use client";

import Link from "next/link";
import { middleHalf } from "@/lib/explain";
import { percent, plural, testPath } from "@/lib/format";
import { useRecentTests } from "@/lib/hooks";
import type { Snapshot } from "@/lib/types";
import { MiniHistogram } from "./mini-histogram";

/** The tests with the newest results, so the dashboards are one click from the front door. */
export function LiveNow({ initial }: { initial: Snapshot[] }) {
  const tests = useRecentTests(2, initial);
  if (!tests?.length) return null;
  return (
    <section className="live-now" aria-labelledby="live-now-heading">
      <h2 id="live-now-heading"><span className="live-bug"><i aria-hidden="true" />Live</span> Newest results</h2>
      <ul>
        {tests.map(({ test_id, aggregate, histogram }) => (
          <li key={test_id} className="card">
            <p className="live-now-name"><Link href={testPath(test_id)}>See test {test_id} live</Link></p>
            <p className="card-mean"><b>{percent(aggregate.mean)}</b> average</p>
            <MiniHistogram bins={histogram.bins} label={middleHalf(aggregate)} />
            <p className="muted">{plural(aggregate.count, "student")} so far</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
