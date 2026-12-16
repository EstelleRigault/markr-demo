"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePolling } from "@/lib/hooks";

export default function TestNotFound() {
  const testId = decodeURIComponent(usePathname().split("/")[2] ?? "");

  // Someone may open the page before the first papers are scanned.
  usePolling(async (signal) => {
    const response = await fetch(`/api/results/${encodeURIComponent(testId)}/aggregate`, { cache: "no-store", signal });
    if (response.ok) window.location.reload();
  }, 4000);

  return (
    <div className="page">
      <h1>Test not found</h1>
      <div className="empty">
        <p className="lede">
          There are no results for test {testId} yet. If marking has just started, keep this page
          open: it will switch to the live results when the first ones arrive.
        </p>
        <Link className="button-link" href="/tests">Back to all tests</Link>
      </div>
    </div>
  );
}
