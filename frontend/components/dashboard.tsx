"use client";

import { useCallback, useEffect, useState } from "react";
import { SMALL_GROUP, clock, movement, percent, plural, whole } from "@/lib/format";
import { spokenSummary, stats, type StatKey } from "@/lib/explain";
import { useRolling } from "@/lib/hooks";
import type { LiveTest } from "@/lib/types";
import { useLiveTest, type Change } from "@/lib/use-live-test";
import { CompareView } from "./compare-view";
import { ExplainView } from "./explain-view";
import { Histogram } from "./histogram";
import { LatestView } from "./latest-view";
import { ConnectionNotice } from "./offline";
import { PresenterBar, usePresenter } from "./presenter";
import { Ticker } from "./ticker";
import { ToCheck } from "./to-check";

const views = ["Live", "Latest", "Explain", "Compare"] as const;
type View = (typeof views)[number];
const VIEW_SECONDS = 20;

export function Dashboard({ initial }: { initial: LiveTest }) {
  const { test, change, refreshedAt, connected, announcement } = useLiveTest(initial);
  const { aggregate } = test;
  const [view, setView] = useState<View>("Live");
  const { presenting, playing, setPlaying, setLastTest } = usePresenter();

  // The big screen never shows numbers small enough to give away one student's mark, including earlier averages.
  const withheld = presenting && aggregate.count < SMALL_GROUP;
  const shown = presenting ? { ...test, activity: test.activity.filter((item) => item.student_count >= SMALL_GROUP) } : test;

  useEffect(() => setLastTest(test.test_id), [test.test_id, setLastTest]);

  const step = useCallback((by: number) => {
    setView((now) => views[(views.indexOf(now) + by + views.length) % views.length]!);
  }, []);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === " " && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        setPlaying((now) => !now);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [presenting, step, setPlaying]);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => step(1), VIEW_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [playing, view, step]);

  return (
    <div className="dashboard">
      <div className="dash-top">
        <div className="dash-title">
          <h1>Test {test.test_id}</h1>
          {/* Screen readers get the gist first. The details follow under headings they can jump between. */}
          {!withheld && <p className="sr-only">{spokenSummary(test)}</p>}
          <p>
            Results so far, out of {plural(test.marks_available, "mark")}
            {/* For staff, so it stays off the big screen. */}
            {!presenting && <ToCheck testId={test.test_id} count={test.scans.differs} />}
          </p>
        </div>
        <div className="freshness" data-connected={connected}>
          <span className="live-bug"><i key={change?.key} aria-hidden="true" />{connected ? "Live" : "Reconnecting"}</span>
          <span className="refreshed">
            {refreshedAt ? <>Last refreshed <time dateTime={refreshedAt.toISOString()}>{clock(refreshedAt)}</time></> : "Last refreshed just now"}
          </span>
        </div>
        {!withheld && <div className="dash-controls">
          <div className="switch" role="group" aria-label="View">
            {views.map((name) => (
              <button key={name} type="button" data-track={name.toLowerCase()} aria-pressed={view === name} onClick={() => setView(name)}>
                {name}
                {playing && view === name && (
                  <i className="view-timer" aria-hidden="true" style={{ animationDuration: `${VIEW_SECONDS}s` }} />
                )}
              </button>
            ))}
          </div>
        </div>}
      </div>

      {/* Filled only when results arrive, so a first visit is silent. */}
      <p role="status" className="sr-only">{!withheld && announcement}</p>

      {withheld ? (
        <div className="withheld">
          <h2>Waiting for more results</h2>
          <p>{`${plural(aggregate.count, "result")} so far. The numbers appear here once there are ${SMALL_GROUP}, so nobody's own mark is on show.`}</p>
        </div>
      ) : <div className="dash-body">
        <dl className="score">
          <Stat name="mean" test={test} change={change}>
            {change && <Delta change={change} by={aggregate.mean - change.previous.aggregate.mean} />}
          </Stat>
          <Stat name="count" test={test} change={change}>
            {change && change.newStudents > 0 && (
              <b className="delta" key={change.key}>+{whole(change.newStudents)}</b>
            )}
          </Stat>
        </dl>

        <div className="stage" key={view}>
          {view === "Live" && (
            <>
              <h2 className="sr-only">How the scores are spread</h2>
              <Histogram test={test} change={change} rows={presenting ? 12 : 16} showAverage />
            </>
          )}
          {view === "Latest" && <LatestView test={shown} change={change} />}
          {view === "Explain" && <ExplainView test={test} change={change} cycle={playing} />}
          {view === "Compare" && <CompareView test={test} limit={presenting ? 6 : 8} />}
        </div>

        <h2 className="sr-only">More statistics</h2>
        <dl className="strip">
          {(["min", "p25", "p50", "p75", "max", "stddev"] as const).map((name) => (
            <Stat key={name} name={name} test={test} change={change} />
          ))}
        </dl>
      </div>}

      {!presenting && aggregate.count < SMALL_GROUP && (
        <p className="notice">
          <strong>Small group.</strong> With only {plural(aggregate.count, "result")}, these numbers could reveal how an
          individual student did. Think before showing them publicly.
        </p>
      )}
      <ConnectionNotice connected={connected} />

      {!withheld && <Ticker test={shown} />}
      <PresenterBar page="test" plays={!withheld} />
    </div>
  );
}

/**
 * The value is a group named by its label and itself, so it's heard as "Mean 65%" in one go.
 * The group sits inside the <dd> because browsers ignore names given to a <dd> directly.
 */
function Stat({ name, test, change, children }: {
  name: StatKey;
  test: LiveTest;
  change: Change | null;
  children?: React.ReactNode;
}) {
  const { label, code, show } = stats[name];
  const value = test.aggregate[name];
  const shown = useRolling(value);
  const moved = change !== null && change.previous.aggregate[name] !== value;
  return (
    <div className={`stat stat-${name}`}>
      <dt id={`stat-${name}`}>{label}{code && <> <code aria-hidden={!code.startsWith("p")}>{code}</code></>}</dt>
      <dd>
        <span
          key={moved ? change.key : undefined} // a new key replays the pulse
          id={`stat-${name}-value`}
          className="stat-value"
          role="group"
          aria-labelledby={`stat-${name} stat-${name}-value`}
          data-moved={moved ? "" : undefined}
        >
          {show(shown)}
        </span>
        {children && <span className="stat-extra" aria-hidden="true">{children}</span>}
      </dd>
    </div>
  );
}

function Delta({ change, by }: { change: Change; by: number }) {
  const text = movement(by);
  return (
    <b className="delta" key={change.key}>
      {text === "steady" ? "No change" : `${by > 0 ? "▲" : "▼"} ${text}`}
    </b>
  );
}
