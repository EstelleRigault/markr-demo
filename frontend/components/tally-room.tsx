"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { percent, plural, testPath, whole } from "@/lib/format";
import { usePresenter, useReducedMotion, useRolling, useTally } from "@/lib/hooks";
import { TALLY_ROWS, TALLY_SECONDS, type Tally, type TallyTest } from "@/lib/types";
import { SpreadBar } from "./spread-bar";

/** Every test on one board, with the newest results at the top. Each row opens that test. */
export function TallyRoom({ initial }: { initial: Tally }) {
  const { tally, connected } = useTally(TALLY_ROWS, initial);
  const { presenting, present, stop } = usePresenter();
  const announcement = useAnnouncement(tally!);
  const { results, tests, last_minute, latest } = tally!;

  return (
    <div className="dashboard">
      <div className="dash-top">
        <div className="dash-title">
          <h1>Tally Room</h1>
          <p>Every exam, as the results come in</p>
        </div>
        <div className="freshness" data-connected={connected}>
          <span className="live-bug"><i aria-hidden="true" />{connected ? "Live" : "Reconnecting"}</span>
          <span className="muted">Updates every {TALLY_SECONDS} seconds</span>
        </div>
        <div className="dash-controls">
          <button type="button" className="quiet" onClick={presenting ? stop : present}>{presenting ? "Exit" : "Present"}</button>
        </div>
      </div>

      {/* Filled only when results arrive, so a first visit is silent. */}
      <p role="status" className="sr-only">{announcement}</p>

      <div className="tally-body">
        <dl className="score tally-totals">
          <Total label="Results in" value={results} />
          <Total label="In the last minute" value={last_minute} />
          <Total label="Tests" value={tests} />
        </dl>
        {latest.length > 0 ? (
          <Board latest={latest} total={tests} />
        ) : (
          <div className="empty">
            <p className="lede">
              {tests === 0
                ? "No results have come in yet. Tests appear here as soon as the first file is uploaded."
                : "Tests appear here once they have five results. Fewer could identify a student."}
            </p>
            <Link className="button-link" href={tests === 0 ? "/" : "/tests"}>
              {tests === 0 ? "Upload exam results" : "See all tests"}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd className="stat-value">{whole(Math.round(useRolling(value)))}</dd>
    </div>
  );
}

function Board({ latest, total }: { latest: TallyTest[]; total: number }) {
  // Rows stay put while someone is choosing one, so it can't move from under them. Numbers keep updating.
  const [held, setHeld] = useState<string[] | null>(null);
  const [pinned, setPinned] = useState(false);
  const rows = held ? inOrder(latest, held) : latest;
  const hold = () => setHeld(held ?? latest.map((test) => test.test_id));
  const release = () => !pinned && setHeld(null);
  const list = useSlidingRows();
  const firstSeen = useRef(new Map(latest.map((test) => [test.test_id, test.version])));

  return (
    <section className="board" aria-labelledby="board-heading">
      <div className="board-head">
        <h2 id="board-heading">Newest results first</h2>
        <button
          type="button"
          className="quiet"
          aria-pressed={pinned}
          onClick={() => {
            setPinned(!pinned);
            setHeld(pinned ? null : rows.map((test) => test.test_id));
          }}
        >
          Hold order
        </button>
      </div>
      <p className="board-row board-labels" aria-hidden="true">
        <span>Test</span><span>Students</span><span>Last minute</span><span className="board-scale"><span>0%</span><span>Middle half of students</span><span>100%</span></span><span>Average</span>
      </p>
      <ol ref={list} onPointerEnter={hold} onPointerLeave={release} onFocus={hold} onBlur={release}>
        {rows.map(({ test_id, version, aggregate, last_minute }) => (
          <li key={test_id} className="board-row">
            {/* A new key replays the flash each time this test has new results. */}
            {version !== firstSeen.current.get(test_id) && <i key={version} className="board-flash" aria-hidden="true" />}
            <Link href={testPath(test_id)}>Test {test_id}</Link>
            <span>{whole(aggregate.count)}<span className="sr-only"> students</span></span>
            <span className="board-new">{last_minute > 0 && <>+{whole(last_minute)}<span className="sr-only"> in the last minute</span></>}</span>
            <SpreadBar stats={aggregate} />
            <b><span className="sr-only">Average </span>{percent(aggregate.mean)}</b>
          </li>
        ))}
      </ol>
      <p><Link href="/tests">{total === 1 ? "Find it in the full list" : `Find one of all ${plural(total, "test")}`}</Link></p>
    </section>
  );
}

/** Keeps tests in a remembered order, with any newcomers at the end. */
function inOrder(tests: TallyTest[], order: string[]): TallyTest[] {
  const place = ({ test_id }: TallyTest) => (order.includes(test_id) ? order.indexOf(test_id) : order.length);
  return [...tests].sort((a, b) => place(a) - place(b));
}

/** When the order changes, each row slides from where it was to where it is now. */
function useSlidingRows() {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new WeakMap<Element, number>());
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    for (const row of list.current!.children as HTMLCollectionOf<HTMLElement>) {
      const moved = (tops.current.get(row) ?? row.offsetTop) - row.offsetTop;
      if (moved !== 0 && !reduced) {
        row.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: 1000, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
      }
      tops.current.set(row, row.offsetTop);
    }
  });
  return list;
}

/** One short sentence for screen readers each time results arrive. */
function useAnnouncement(tally: Tally): string {
  const [announcement, setAnnouncement] = useState("");
  const told = useRef(tally.results);
  useEffect(() => {
    const arrived = tally.results - told.current;
    if (arrived <= 0) return;
    told.current = tally.results;
    setAnnouncement(`${plural(arrived, "new result")}. ${whole(tally.results)} in so far.`);
  }, [tally]);
  return announcement;
}
