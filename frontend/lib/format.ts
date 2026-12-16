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

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${whole(count)} ${count === 1 ? one : many}`;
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

/** Number order for numbers, so test 9 comes before test 10. */
export const byTestId = new Intl.Collator("en", { numeric: true }).compare;
