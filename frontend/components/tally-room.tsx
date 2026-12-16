"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { spokenScores } from "@/lib/explain";
import { percent, plural, testPath, whole } from "@/lib/format";
import { useAnnouncement, useReducedMotion, useRolling, useTally } from "@/lib/hooks";
import { TALLY_ROWS, TALLY_SECONDS, type Tally, type TallyTest } from "@/lib/types";
import { ConnectionNotice } from "./offline";
import { PresenterBar, usePresenter } from "./presenter";
import { SpreadBar } from "./spread-bar";

/** Every test on one board: the newest results, or a page of the full list. Each row opens that test. */
export function TallyRoom({ initial }: { initial: Tally }) {
  const [page, setPage] = useState<number | null>(null); // null shows the newest results
  const { tally, connected } = useTally(TALLY_ROWS, page, initial);
  const { presenting, playing } = usePresenter();
  const announcement = useNews(tally!);
  const { results, tests, listed, last_minute, board } = tally!;
  const pages = Math.ceil(listed / TALLY_ROWS);
  const turn = useCallback((by: number) => setPage((now) => ((now ?? 1) - 1 + by + pages) % pages + 1), [pages]);

  // On the big screen, the full list turns its own pages so everyone sees every test.
  const turning = playing && page !== null;
  useEffect(() => {
    if (!turning) return;
    const timer = setTimeout(() => turn(1), TALLY_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [turning, page, turn]);

  return (
    <div className="dashboard">
      <div className="dash-top">
        <div className="dash-title">
          <h1>Tally Room</h1>
          <p>Exam results from across Vicumbria</p>
        </div>
        <div className="freshness" data-connected={connected}>
          <span className="live-bug"><i key={results} aria-hidden="true" />{connected ? "Live" : "Reconnecting"}</span>
          <span className="muted">Updates every {TALLY_SECONDS} seconds</span>
        </div>
        {listed > 0 && (
          <div className="dash-controls">
            <div className="switch" role="group" aria-label="Show">
              <button type="button" data-track="newest" aria-pressed={page === null} onClick={() => setPage(null)}>Newest</button>
              <button type="button" data-track="all-tests" aria-pressed={page !== null} onClick={() => setPage(page ?? 1)}>All tests</button>
            </div>
          </div>
        )}
      </div>

      {/* Filled only when results arrive, so a first visit is silent. */}
      <p role="status" className="sr-only">{announcement}</p>

      <div className="tally-body">
        <dl className="score tally-totals">
          <Total label="Results in" value={results} />
          <Total label="In the last minute" value={last_minute} />
          <Total label="Tests" value={tests} />
        </dl>
        {listed > 0 ? (
          <section className="board" aria-labelledby="board-heading">
            <div className="board-head">
              <h2 id="board-heading">{tally!.page === null ? "Newest results first" : "All tests"}</h2>
              {page !== null && tally!.page !== null && (
                <div className="board-pages">
                  <span aria-live={turning ? "off" : "polite"}>
                    {(tally!.page - 1) * TALLY_ROWS + 1} to {(tally!.page - 1) * TALLY_ROWS + board.length} of {whole(listed)}
                  </span>
                  <button type="button" className="quiet" onClick={() => turn(-1)}>Previous</button>
                  <button type="button" className="quiet" onClick={() => turn(1)}>Next</button>
                </div>
              )}
            </div>
            <p className="board-row board-labels" aria-hidden="true">
              <span>Test</span><span>Students</span><span>Last minute</span>
              <span className="board-scale"><span>0%</span><span>Middle half of students</span><span>100%</span></span>
              <span>Average</span>
            </p>
            {/* A new key for each page, so only rows that were already showing can slide or flash. */}
            <Board key={tally!.page} tests={board} />
            <p className="board-foot">
              {!presenting && <Link href="/tests">{`Find one of all ${plural(tests, "test")}`}</Link>}
              {tests > listed && (
                <span className="muted">{plural(tests - listed, "test")} not shown, with fewer than five results</span>
              )}
            </p>
          </section>
        ) : (
          <div className="empty">
            <h2>{tests === 0 ? "Waiting for the first results" : "Not enough results to show yet"}</h2>
            <p className="lede">
              {tests === 0
                ? "Tests appear here by themselves as soon as the first file is uploaded."
                : "A test appears here once it has five results. Fewer could identify a student."}
            </p>
            {!presenting && (
              <Link className="button-link" href={tests === 0 ? "/" : "/tests"}>
                {tests === 0 ? "Upload exam results" : "See all tests"}
              </Link>
            )}
          </div>
        )}
      </div>
      <ConnectionNotice connected={connected} />
      <PresenterBar page="tally" plays={page !== null} />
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

function Board({ tests }: { tests: TallyTest[] }) {
  // Rows stay put while someone is choosing one, so it can't move from under them. Numbers keep updating.
  const [held, setHeld] = useState<string[] | null>(null);
  const rows = held ? inOrder(tests, held) : tests;
  const hold = () => setHeld(held ?? tests.map((test) => test.test_id));
  const release = () => setHeld(null);
  const list = useSlidingRows();
  const firstSeen = useRef(new Map(tests.map((test) => [test.test_id, test.version])));

  return (
    <ol ref={list} onPointerEnter={hold} onPointerLeave={release} onFocus={hold} onBlur={release}>
      {rows.map(({ test_id, version, aggregate, last_minute }) => (
        <li key={test_id} className="board-row">
          {/* A new key replays the flash each time this test has new results. */}
          {version !== firstSeen.current.get(test_id) && <i key={version} className="board-flash" aria-hidden="true" />}
          <Link href={testPath(test_id)}>Test {test_id}</Link>
          <span className="sr-only">{spokenScores(aggregate)}{last_minute > 0 && ` ${whole(last_minute)} new in the last minute.`}</span>
          <span aria-hidden="true">{whole(aggregate.count)}</span>
          <span aria-hidden="true" className="board-new">{last_minute > 0 && `+${whole(last_minute)}`}</span>
          <SpreadBar stats={aggregate} />
          <b aria-hidden="true">{percent(aggregate.mean)}</b>
        </li>
      ))}
    </ol>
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

/** One short sentence for screen readers when results arrive. */
function useNews(tally: Tally): string {
  const { announcement, announce } = useAnnouncement();
  const told = useRef(tally.results);
  useEffect(() => {
    if (tally.results <= told.current) return;
    announce(() => {
      const arrived = tally.results - told.current;
      told.current = tally.results;
      return `${plural(arrived, "new result")}. ${whole(tally.results)} in so far.`;
    });
  }, [tally, announce]);
  return announcement;
}
