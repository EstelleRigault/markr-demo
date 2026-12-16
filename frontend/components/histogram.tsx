import type { CSSProperties } from "react";
import { typicalSpread } from "@/lib/explain";
import { plural, span, whole } from "@/lib/format";
import type { Aggregate, LiveTest } from "@/lib/types";
import type { Change } from "@/lib/use-live-test";

/** A part of the score range to point out, such as the middle half of students. */
export interface Highlight {
  from: number;
  to: number;
  label: string;
}

interface Props {
  test: LiveTest;
  /** The latest update, so new students can be shown arriving. */
  change: Change | null;
  /** Rows of bubbles in each bar. Narrower charts need more, to keep the bubbles evenly spaced. */
  rows: number;
  highlight?: Highlight;
  /** Marks the average, the middle half and the typical spread. */
  showAverage?: boolean;
}

/**
 * Score distribution drawn as an answer sheet: each bar is a column of bubbles,
 * shaded in from the bottom. Every bar is a real element with its own description.
 */
export function Histogram({ test, change, rows, highlight, showAverage = false }: Props) {
  const stats = test.aggregate;
  const { bins } = test.histogram;
  const before = change?.previous.histogram.bins ?? bins;
  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  // Stop at the nearest half bubble, so bars never end in a sliver. The count above is exact.
  const height = (count: number) =>
    count === 0 ? 0 : Math.max(1, Math.round((count / tallest) * rows * 2)) / (rows * 2);
  return (
    <figure className="histogram" aria-label={`Histogram of scores for test ${test.test_id}`}>
      <div className="plot">
        {highlight && (
          <div className="plot-band" aria-hidden="true" style={span(highlight.from, highlight.to)}>
            <span data-edge={highlight.from > 72 ? "right" : undefined}>{highlight.label}</span>
          </div>
        )}
        <ol className="bars">
          {bins.map((bin, i) => {
            const earlier = Math.min(bin.count, before[i]?.count ?? bin.count);
            const gained = bin.count - earlier;
            return (
              <li
                key={bin.lower_pct}
                style={{ "--h": height(bin.count), "--from": height(earlier), "--rows": rows } as CSSProperties}
              >
                <div
                  className="bar"
                  role="img"
                  aria-label={`${bin.lower_pct}% to ${bin.upper_pct}%: ${plural(bin.count, "student")}`}
                >
                  <span className="bar-track" />
                  <span className="bar-fill" />
                  {gained > 0 && <span className="bar-new" key={change?.key} />}
                </div>
                <span className="bar-count" aria-hidden="true">
                  {whole(bin.count)}
                  {gained > 0 && <b key={change?.key}>+{whole(gained)}</b>}
                </span>
              </li>
            );
          })}
        </ol>
        {showAverage && (
          <div className="plot-mean" aria-hidden="true" style={{ left: `${stats.mean}%` }}>
            <span data-edge={stats.mean > 85 ? "right" : undefined}>Average</span>
          </div>
        )}
      </div>
      <div className="axis" aria-hidden="true">
        {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((tick) => (
          <span key={tick} style={{ left: `${tick}%` }}>{tick}%</span>
        ))}
      </div>
      {showAverage && <RangeRail stats={stats} />}
    </figure>
  );
}

/** Where the middle half of students and the typical spread sit, lined up with the bars above. */
function RangeRail({ stats }: { stats: Aggregate }) {
  const spread = typicalSpread(stats);
  return (
    <div className="rail" aria-hidden="true">
      <div className="rail-row">
        <i className="rail-line" style={span(stats.min, stats.max)} />
        <i className="rail-box" style={span(stats.p25, stats.p75)} />
        <i className="rail-tick" style={{ left: `${stats.p50}%` }} />
      </div>
      <div className="rail-row">
        <i className="rail-spread" style={span(spread.low, spread.high)} />
      </div>
      <p className="rail-key">
        <span><i className="key-box" />Middle half of students</span>
        <span><i className="key-spread" />Typical spread around the average</span>
      </p>
    </div>
  );
}
