"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SMALL_GROUP, clock, movement, percent, plural, whole } from "@/lib/format";
import { stats, type StatKey } from "@/lib/explain";
import { useReducedMotion, useRolling } from "@/lib/hooks";
import type { LiveTest } from "@/lib/types";
import { useLiveTest, type Change } from "@/lib/use-live-test";
import { CompareView } from "./compare-view";
import { ExplainView } from "./explain-view";
import { Histogram, RangeRail } from "./histogram";
import { LatestView } from "./latest-view";
import { Ticker } from "./ticker";

const views = ["Live", "Latest", "Explain", "Compare"] as const;
type View = (typeof views)[number];
const VIEW_SECONDS = 20;

export function Dashboard({ initial }: { initial: LiveTest }) {
  const { test, change, refreshedAt, connected, announcement } = useLiveTest(initial);
  const { aggregate } = test;
  const reduced = useReducedMotion();
  const [view, setView] = useState<View>("Live");
  const [presenting, setPresenting] = useState(false);
  const [playing, setPlaying] = useState(false);

  const step = useCallback((by: number) => {
    setView((now) => views[(views.indexOf(now) + by + views.length) % views.length]!);
  }, []);

  const stop = useCallback(() => {
    setPresenting(false);
    setPlaying(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  function present() {
    setPresenting(true);
    setPlaying(!reduced);
    // Some browsers refuse full screen. The larger layout works either way.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  useEffect(() => {
    document.documentElement.toggleAttribute("data-presenting", presenting);
    if (!presenting) return;
    const onFullscreen = () => !document.fullscreenElement && stop();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "Escape") stop();
      else if (event.key === " " && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        setPlaying((now) => !now);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.removeAttribute("data-presenting");
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onKey);
    };
  }, [presenting, step, stop]);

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
          <p>Results so far, out of {plural(test.marks_available, "mark")}</p>
        </div>
        <div className="freshness" data-connected={connected}>
          <span className="live-bug"><i key={change?.key} aria-hidden="true" />{connected ? "Live" : "Reconnecting"}</span>
          <span className="refreshed">
            {refreshedAt ? <>Last refreshed <time dateTime={refreshedAt.toISOString()}>{clock(refreshedAt)}</time></> : "Last refreshed just now"}
          </span>
        </div>
        <div className="dash-controls">
          <div className="switch" role="group" aria-label="View">
            {views.map((name) => (
              <button key={name} type="button" aria-pressed={view === name} onClick={() => setView(name)}>
                {name}
                {playing && view === name && (
                  <i className="view-timer" aria-hidden="true" style={{ animationDuration: `${VIEW_SECONDS}s` }} />
                )}
              </button>
            ))}
          </div>
          {presenting ? (
            <>
              <button type="button" className="quiet" onClick={() => setPlaying(!playing)}>
                {playing ? "Pause" : "Play"}
              </button>
              <button type="button" className="quiet" onClick={stop}>Exit</button>
            </>
          ) : (
            <button type="button" className="quiet" onClick={present}>Present</button>
          )}
        </div>
      </div>

      {/* Filled only when results arrive, so a first visit is silent. */}
      <p role="status" className="sr-only">{announcement}</p>

      <div className="dash-body">
        <dl className="score">
          <Stat name="mean" value={aggregate.mean} changeKey={change?.key}>
            <Delta change={change} />
          </Stat>
          <Stat name="count" value={aggregate.count} changeKey={change?.key}>
            {change && change.newStudents > 0 && (
              <b className="delta" key={change.key}>+{whole(change.newStudents)}</b>
            )}
          </Stat>
        </dl>

        <div className="stage" key={view}>
          {view === "Live" && (
            <Histogram
              label={`Histogram of scores for test ${test.test_id}`}
              bins={test.histogram.bins}
              before={change?.binsBefore}
              changeKey={change?.key}
              stats={aggregate}
              rows={presenting ? 12 : 16}
            >
              <RangeRail stats={aggregate} />
            </Histogram>
          )}
          {view === "Latest" && <LatestView test={test} change={change} />}
          {view === "Explain" && <ExplainView test={test} change={change} cycle={playing} />}
          {view === "Compare" && <CompareView test={test} limit={presenting ? 6 : 8} />}
        </div>

        <dl className="strip">
          {(["min", "p25", "p50", "p75", "max", "stddev"] as const).map((name) => (
            <Stat key={name} name={name} value={aggregate[name]} changeKey={change?.key} />
          ))}
        </dl>
      </div>

      {aggregate.count < SMALL_GROUP && (
        <p className="small-group">
          <strong>Small group.</strong> With only {plural(aggregate.count, "result")}, these numbers could reveal how an
          individual student did. Think before showing them publicly.
        </p>
      )}
      {!connected && (
        <p className="small-group">
          <strong>Connection lost.</strong> These are the last numbers we received. We&apos;re still trying.
        </p>
      )}

      <Ticker test={test} />
    </div>
  );
}

/**
 * The value is a group named by its label and itself, so it's heard as "Mean 65%" in one go.
 * The group sits inside the <dd> because browsers ignore names given to a <dd> directly.
 */
function Stat({ name, value, changeKey, children }: {
  name: StatKey;
  value: number;
  changeKey?: string;
  children?: React.ReactNode;
}) {
  const { label, code, show } = stats[name];
  const shown = useRolling(value);
  const first = useRef(value);
  const [moved, setMoved] = useState<string | undefined>();
  useEffect(() => {
    if (first.current === value) return;
    first.current = value;
    setMoved(changeKey);
  }, [value, changeKey]);
  return (
    <div className={`stat stat-${name}`}>
      <dt id={`stat-${name}`}>{label}{code && <> <code>{code}</code></>}</dt>
      <dd>
        <span
          key={moved}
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

function Delta({ change }: { change: Change | null }) {
  if (!change) return null;
  const text = movement(change.meanDelta);
  return (
    <b className="delta" key={change.key}>
      {text === "steady" ? "No change" : `${change.meanDelta > 0 ? "▲" : "▼"} ${text}`}
    </b>
  );
}
