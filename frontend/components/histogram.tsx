import type { CSSProperties, ReactNode } from "react";
import { plural, whole } from "@/lib/format";
import type { Aggregate, Bin } from "@/lib/types";

/** A part of the score range to point out, such as the middle half of students. */
export interface Highlight {
  from: number;
  to: number;
  label: string;
}

interface Props {
  label: string;
  bins: Bin[];
  /** The bins before the latest change, so new students can be shown arriving. */
  before?: Bin[] | null;
  changeKey?: string;
  stats?: Aggregate;
  highlight?: Highlight | null;
  /** Rows of bubbles in each bar. Narrower charts need more, to keep the bubbles evenly spaced. */
  rows?: number;
  children?: ReactNode;
}

/**
 * Score distribution drawn as an answer sheet: each bar is a column of bubbles,
 * shaded in from the bottom. Every bar is a real element with its own description.
 */
export function Histogram({ label, bins, before, changeKey, stats, highlight, rows = 16, children }: Props) {
  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  // Stop at the nearest half bubble, so bars never end in a sliver. The count above is exact.
  const height = (count: number) =>
    count === 0 ? 0 : Math.max(1, Math.round((count / tallest) * rows * 2)) / (rows * 2);
  return (
    <figure className="histogram" aria-label={label}>
      <div className="plot">
        {highlight && (
          <div
            className="plot-band"
            aria-hidden="true"
            style={{ left: `${highlight.from}%`, width: `${Math.max(0, highlight.to - highlight.from)}%` }}
          >
            <span data-edge={highlight.from > 72 ? "right" : undefined}>{highlight.label}</span>
          </div>
        )}
        <ol className="bars">
          {bins.map((bin, i) => {
            const earlier = Math.min(bin.count, before?.[i]?.count ?? bin.count);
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
                  data-count={bin.count}
                >
                  <span className="bar-track" />
                  <span className="bar-fill" />
                  {gained > 0 && <span className="bar-new" key={changeKey} />}
                </div>
                <span className="bar-count" aria-hidden="true">
                  {whole(bin.count)}
                  {gained > 0 && <b key={changeKey}>+{whole(gained)}</b>}
                </span>
              </li>
            );
          })}
        </ol>
        {stats && (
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
      {children}
    </figure>
  );
}

/** Where the middle half of students and the typical spread sit, lined up with the bars above. */
export function RangeRail({ stats }: { stats: Aggregate }) {
  const low = Math.max(0, stats.mean - stats.stddev);
  const high = Math.min(100, stats.mean + stats.stddev);
  return (
    <div className="rail" aria-hidden="true">
      <div className="rail-row">
        <i className="rail-line" style={{ left: `${stats.min}%`, right: `${100 - stats.max}%` }} />
        <i className="rail-box" style={{ left: `${stats.p25}%`, right: `${100 - stats.p75}%` }} />
        <i className="rail-tick" style={{ left: `${stats.p50}%` }} />
      </div>
      <div className="rail-row">
        <i className="rail-spread" style={{ left: `${low}%`, right: `${100 - high}%` }} />
      </div>
      <p className="rail-key">
        <span><i className="key-box" />Middle half of students</span>
        <span><i className="key-spread" />Typical spread around the average</span>
      </p>
    </div>
  );
}
