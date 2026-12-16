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

  const next = explanations[(explanations.indexOf(current) + 1) % explanations.length]!.key;

  useEffect(() => {
    if (!cycle) return;
    const timer = setTimeout(() => setChosen(next), CYCLE_MS);
    return () => clearTimeout(timer);
  }, [cycle, next]);

  return (
    <div className="explain">
      <Histogram test={test} change={change} rows={32} highlight={current.highlight} />
      <div className="explain-side">
        <h2>What the numbers mean</h2>
        <ul>
          {explanations.map((item) => (
            <li key={item.key} data-chosen={item.key === chosen || undefined}>
              <button type="button" aria-pressed={item.key === chosen} aria-describedby={item.key === chosen ? undefined : `explain-${item.key}`} onClick={() => setChosen(item.key)}>
                <i className="bubble" data-filled={item.key === chosen || undefined} aria-hidden="true" />
                <span>{item.title}</span>
                <b aria-hidden="true">{stats[item.key].show(test.aggregate[item.key])}</b>
              </button>
              <p id={`explain-${item.key}`}>{item.sentence}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
