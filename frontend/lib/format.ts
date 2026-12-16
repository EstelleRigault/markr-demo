/** 50.802 → "50.8%", 65 → "65%" */
export function percent(value: number): string {
  return `${round(value)}%`;
}

export function round(value: number): string {
  return String(Number(value.toFixed(1)));
}

export function whole(value: number): string {
  return value.toLocaleString("en-AU");
}

export function plural(count: number, word: string): string {
  return `${whole(count)} ${word}${count === 1 ? "" : "s"}`;
}

/** "up 0.4", "down 1.2" or "steady" */
export function movement(delta: number): string {
  const size = round(Math.abs(delta));
  return size === "0" ? "steady" : `${delta > 0 ? "up" : "down"} ${size}`;
}

export function clock(value: Date | string): string {
  return new Date(value).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", second: "2-digit" });
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return plural(bytes, "byte");
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Below this many results, statistics could give away how one student did. */
export const SMALL_GROUP = 5;

export const testPath = (testId: string) => `/tests/${encodeURIComponent(testId)}`;

/** Places something between two scores on a 0% to 100% scale. */
export const span = (from: number, to: number) => ({ left: `${from}%`, right: `${100 - to}%` });

const collator = new Intl.Collator("en", { numeric: true });
/** Sorts tests in number order, so test 9 comes before test 10. */
export const byTestId = (a: { test_id: string }, b: { test_id: string }) => collator.compare(a.test_id, b.test_id);
