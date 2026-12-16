import type { Bin } from "@/lib/types";

const none: Bin[] = Array.from({ length: 10 }, (_, i) => ({ lower_pct: i * 10, upper_pct: i * 10 + 10, count: 0 }));

/** A small outline of the scores. Without bins it draws empty columns, ready to fill. */
export function MiniHistogram({ bins = none, label }: { bins?: Bin[]; label: string }) {
  const tallest = Math.max(1, ...bins.map((bin) => bin.count));
  return (
    <div className="mini" role="img" aria-label={label}>
      {bins.map((bin) => <i key={bin.lower_pct}><b style={{ transform: `scaleY(${bin.count / tallest})` }} /></i>)}
    </div>
  );
}
