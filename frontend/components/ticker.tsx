"use client";

import { useState } from "react";
import { percent, plural, whole } from "@/lib/format";
import type { LiveTest } from "@/lib/types";
import { usePresenter } from "./presenter";

function facts(test: LiveTest): string[] {
  const { aggregate: a, histogram, scans, activity } = test;
  const busiest = histogram.bins.reduce((best, bin) => (bin.count > best.count ? bin : best));
  const half = histogram.bins.filter((bin) => bin.lower_pct >= 50).reduce((sum, bin) => sum + bin.count, 0);
  const last = activity.at(-1);
  const earlier = activity.at(-6);
  return [
    `${plural(a.count, "student")} counted from ${plural(scans.scans, "scan")}`,
    `Average score ${percent(a.mean)}`,
    `Most common range ${busiest.lower_pct}% to ${busiest.upper_pct}%, with ${plural(busiest.count, "student")}`,
    `${percent((half / a.count) * 100)} of students scored half marks or better`,
    last && last.new_students > 0 ? `Latest delivery added ${plural(last.new_students, "result")}` : "",
    last && earlier && Math.abs(last.mean - earlier.mean) >= 0.05
      ? `Average has moved from ${percent(earlier.mean)} to ${percent(last.mean)} over the last five updates`
      : "",
    scans.merged > 0 ? `${whole(scans.merged)} rescanned ${scans.merged === 1 ? "paper" : "papers"} merged, highest mark kept` : "",
  ].filter(Boolean);
}

/** Repeats what's already on the page, so screen readers skip it. */
export function Ticker({ test }: { test: LiveTest }) {
  const [paused, setPaused] = useState(false);
  const { presenting, playing } = usePresenter();
  const items = facts(test);
  const run = (
    <ul>
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ul>
  );
  return (
    <div className="ticker" data-paused={(presenting ? !playing : paused) || undefined}>
      <span className="ticker-tag" aria-hidden="true">Results so far</span>
      <div className="ticker-window" aria-hidden="true">
        <div className="ticker-belt" style={{ animationDuration: `${items.join("").length * 0.17}s` }}>
          {run}
          {run}
        </div>
      </div>
      {/* On the big screen, one Pause stops everything. */}
      {!presenting && (
        <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Resume ticker" : "Pause ticker"}</button>
      )}
    </div>
  );
}
