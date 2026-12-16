"use client";

import Link from "next/link";
import { plural, whole } from "@/lib/format";
import { useTally } from "@/lib/hooks";

/** The way in to the live results from the front page. */
export function LiveNow() {
  const { tally } = useTally(1);
  if (!tally?.results) return null;
  return (
    <section className="live-now" aria-labelledby="live-now-heading">
      <h2 id="live-now-heading"><span className="live-bug"><i key={tally.results} aria-hidden="true" />Live</span> {plural(tally.results, "result")} in</h2>
      <p className="muted">
        {plural(tally.tests, "test")}{tally.last_minute > 0 && `, ${whole(tally.last_minute)} in the last minute`}.{" "}
        <Link href="/tally-room">Open the Tally Room</Link>
      </p>
    </section>
  );
}
