"use client";

import { useEffect, useState } from "react";
import { explain, stats, type StatKey } from "@/lib/explain";
import type { LiveTest } from "@/lib/types";
import type { Change } from "@/lib/use-live-test";
import { Histogram } from "./histogram";

const CYCLE_MS = 5000;

export function ExplainView({ test, change, cycle }: { test: LiveTest; change: Change | null; cycle: boolean }) {
  const [chosen, setChosen] = useState<StatKey>("mean");
  const explanations = explain(test.aggregate);
  const current = explanations.find((item) => item.key === chosen)!;

  useEffect(() => {
    if (!cycle) return;
    const keys = explain(test.aggregate).map((item) => item.key);
    const timer = setTimeout(() => setChosen(keys[(keys.indexOf(chosen) + 1) % keys.length]!), CYCLE_MS);
    return () => clearTimeout(timer);
  }, [cycle, chosen, test.aggregate]);

  return (
    <div className="explain">
      <Histogram
        label={`Histogram of scores for test ${test.test_id}`}
        bins={test.histogram.bins}
        before={change?.binsBefore}
        changeKey={change?.key}
        highlight={current.highlight}
        rows={32}
      />
      <div className="explain-side">
        <h2>What the numbers mean</h2>
        <ul>
          {explanations.map((item) => (
            <li key={item.key} data-chosen={item.key === chosen || undefined}>
              <button type="button" aria-pressed={item.key === chosen} onClick={() => setChosen(item.key)}>
                <span>{item.title}</span>
                <b aria-hidden="true">{stats[item.key].show(test.aggregate[item.key])}</b>
              </button>
              <p>{item.sentence}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
