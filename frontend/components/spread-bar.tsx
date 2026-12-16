import { percent, span } from "@/lib/format";
import type { Aggregate } from "@/lib/types";

/** One test's scores on a 0% to 100% line: the full range, the middle half and the average. */
export function SpreadBar({ stats }: { stats: Aggregate }) {
  const { min, p25, p75, max, mean } = stats;
  return (
    <span
      className="spread-bar"
      role="img"
      aria-label={`Middle half scored ${percent(p25)} to ${percent(p75)}, from a full range of ${percent(min)} to ${percent(max)}`}
    >
      <i className="range-line" style={span(min, max)} />
      <i className="range-box" style={span(p25, p75)} />
      <i className="range-mean" style={{ left: `${mean}%` }} />
    </span>
  );
}
