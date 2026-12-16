export interface TestSummary {
  test_id: string;
  student_count: number;
  marks_available: number;
}

export interface ScanTotals {
  scans: number;
  students: number;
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
  scans: ScanTotals;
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
