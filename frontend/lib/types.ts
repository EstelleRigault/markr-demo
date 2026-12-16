export interface TestSummary {
  test_id: string;
  marks_available: number;
  students: number;
  scans: number;
  merged: number;
  differs: number;
  unchecked: number;
}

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

export interface Bin {
  lower_pct: number;
  upper_pct: number;
  count: number;
}

export interface Snapshot {
  test_id: string;
  version: string;
  marks_available: number;
  aggregate: Aggregate;
  histogram: { bins: Bin[]; total: number };
  scans: { scans: number; merged: number; differs: number };
}

export interface Activity {
  id: string;
  at: string;
  scans: number;
  new_students: number;
  raised: number;
  student_count: number;
  mean: number;
}

export interface LiveTest extends Snapshot {
  activity: Activity[];
}

export interface TallyTest extends Snapshot {
  /** New results in the last minute. */
  last_minute: number;
}

/** Every test together, and the ones with the newest results. */
export interface Tally {
  results: number;
  tests: number;
  last_minute: number;
  latest: TallyTest[];
}

/** How often the Tally Room updates. Arrivals are grouped, so people have time to read the board. */
export const TALLY_SECONDS = 10;

/** How many tests the Tally Room's board shows. */
export const TALLY_ROWS = 8;
