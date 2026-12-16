/** How many students obtained each score, lowest score first. */
export type ScoreCounts = ReadonlyArray<readonly [obtained: number, students: number]>;

export interface Aggregate {
  mean: number;
  stddev: number;
  min: number;
  max: number;
  p25: number;
  p50: number;
  p75: number;
  count: number;
}

export interface Histogram {
  bins: { lower_pct: number; upper_pct: number; count: number }[];
  total: number;
}

// Multiply before dividing, so 13 out of 20 is exactly 65 rather than 65.00000000000001.
const percent = (obtained: number, available: number) => (obtained * 100) / available;

export function aggregate(scores: ScoreCounts, available: number): Aggregate {
  let count = 0;
  let sum = 0;
  for (const [obtained, students] of scores) {
    count += students;
    sum += obtained * students;
  }
  const mean = (sum * 100) / (count * available);

  // Population standard deviation: these are all the results, not a sample of them.
  let squares = 0;
  for (const [obtained, students] of scores) {
    squares += students * (percent(obtained, available) - mean) ** 2;
  }

  const scoreAt = (index: number): number => {
    let seen = 0;
    for (const [obtained, students] of scores) {
      seen += students;
      if (index < seen) return percent(obtained, available);
    }
    return percent(scores.at(-1)![0], available);
  };
  // When a percentile falls between two students, interpolate between their scores.
  const percentile = (fraction: number): number => {
    const position = fraction * (count - 1);
    const below = Math.floor(position);
    const low = scoreAt(below);
    return low + (scoreAt(Math.ceil(position)) - low) * (position - below);
  };

  return {
    mean,
    stddev: Math.sqrt(squares / count),
    min: percent(scores[0]![0], available),
    max: percent(scores.at(-1)![0], available),
    p25: percentile(0.25),
    p50: percentile(0.5),
    p75: percentile(0.75),
    count,
  };
}

export function histogram(scores: ScoreCounts, available: number): Histogram {
  const counts = new Array<number>(10).fill(0);
  let total = 0;
  for (const [obtained, students] of scores) {
    // Whole-number arithmetic keeps boundary scores in the right bin. 100% joins the last one.
    const bin = Math.min(9, Math.floor((obtained * 10) / available));
    counts[bin]! += students;
    total += students;
  }
  return {
    bins: counts.map((count, i) => ({ lower_pct: i * 10, upper_pct: i * 10 + 10, count })),
    total,
  };
}
