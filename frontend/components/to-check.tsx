import Link from "next/link";
import { plural } from "@/lib/format";

/** Takes staff straight to the scans whose answers don't add up to the summary marks. */
export function ToCheck({ testId, count }: { testId: string; count: number }) {
  if (count === 0) return null;
  return (
    <Link className="to-check" href={`/review?${new URLSearchParams({ test: testId, check: "1" })}`} prefetch={false}>
      {plural(count, "scan")} to check
    </Link>
  );
}
