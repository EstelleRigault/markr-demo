"use client";

import { clock, movement, percent, plural, whole } from "@/lib/format";
import type { Activity, LiveTest } from "@/lib/types";
import type { Change } from "@/lib/use-live-test";

export function LatestView({ test, change }: { test: LiveTest; change: Change | null }) {
  const { activity } = test;
  const recent = activity.slice(-9).reverse();
  return (
    <div className="latest">
      <section aria-labelledby="swing-heading">
        <h2 id="swing-heading">How the average has moved</h2>
        <Swing activity={activity} />
      </section>
      <section aria-labelledby="feed-heading">
        <h2 id="feed-heading">Just in</h2>
        <ol className="feed">
          {recent.map((item, i) => {
            const previous = activity[activity.length - 2 - i];
            const isNew = change !== null && i === 0;
            return (
              <li key={item.id} data-new={isNew || undefined}>
                <time dateTime={item.at}>{clock(item.at)}</time>
                <strong>
                  {item.new_students > 0
                    ? plural(item.new_students, "new result")
                    : item.raised > 0 ? `${plural(item.raised, "mark")} raised by rescans` : `${plural(item.scans, "rescan")}, no marks changed`}
                </strong>
                <span>
                  {previous ? `Average ${movement(item.mean - previous.mean)}, now ${percent(item.mean)}` : `Average opened at ${percent(item.mean)}`}
                  {item.new_students > 0 && item.raised > 0 && `. ${plural(item.raised, "mark")} raised by rescans`}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

/** The average after each delivery, like the swing line on election night. */
function Swing({ activity }: { activity: Activity[] }) {
  const means = activity.map((item) => item.mean);
  const lowest = Math.min(...means);
  const highest = Math.max(...means);
  const middle = (lowest + highest) / 2;
  // Never zoom in so far that a tiny wobble looks like a landslide.
  const reach = Math.max(2.5, ((highest - lowest) / 2) * 1.25);
  const low = Math.max(0, middle - reach);
  const high = Math.min(100, middle + reach);
  // Both directions run from 0 to 100, and the drawing stretches to fill its space.
  const y = (value: number) => 100 - ((value - low) / (high - low)) * 100;
  const x = (i: number) => (activity.length === 1 ? 100 : (i / (activity.length - 1)) * 100);
  const points = means.map((value, i) => `${x(i).toFixed(2)},${y(value).toFixed(2)}`);
  const last = activity.at(-1)!;
  const first = activity[0]!;

  return (
    <figure className="swing">
      <div className="swing-plot">
        {[high, middle, low].map((value) => (
          <span key={value} className="swing-line" aria-hidden="true" style={{ top: `${y(value)}%` }}>
            {percent(value)}
          </span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
          aria-label={activity.length === 1
            ? `Average opened at ${percent(first.mean)}`
            : `Average went from ${percent(first.mean)} to ${percent(last.mean)} over ${plural(activity.length, "update")}`}>
          <polyline points={points.length === 1 ? `0,${y(last.mean)} ${points[0]}` : points.join(" ")} />
        </svg>
        <i className="swing-now" aria-hidden="true" key={last.id} style={{ top: `${y(last.mean)}%` }}>
          <b>{percent(last.mean)}</b>
        </i>
      </div>
      <figcaption className="muted">
        {activity.length === 1
          ? `${plural(last.student_count, "student")} in the first delivery`
          : `From ${plural(first.student_count, "student")} to ${whole(last.student_count)}`}
      </figcaption>
    </figure>
  );
}
