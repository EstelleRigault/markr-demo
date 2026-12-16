import { span } from "@/lib/format";
import type { Aggregate } from "@/lib/types";

/** One test's scores on a 0% to 100% line: the full range, the middle half and the average. Pair it with `spokenScores`. */
export function SpreadBar({ stats }: { stats: Aggregate }) {
  const { min, p25, p75, max, mean } = stats;
  return (
    <span className="spread-bar" aria-hidden="true">
      <i className="range-line" style={span(min, max)} />
      <i className="range-box" style={span(p25, p75)} />
      <i className="range-mean" style={{ left: `${mean}%` }} />
    </span>
  );
}
