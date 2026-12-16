"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { percent, plural } from "./format";
import { usePolling } from "./hooks";
import type { Bin, LiveTest } from "./types";

const POLL_MS = 2000;
const ANNOUNCE_GAP_MS = 12000;

export interface Change {
  key: string;
  at: Date;
  newStudents: number;
  raised: number;
  scans: number;
  meanDelta: number;
  binsBefore: Bin[];
}

type Pending = Pick<Change, "newStudents" | "raised" | "scans">;

/** One short sentence for screen readers. */
function announce(pending: Pending, test: LiveTest): string {
  const now = `${plural(test.aggregate.count, "student")} so far, mean ${percent(test.aggregate.mean)}.`;
  if (pending.newStudents > 0) return `${plural(pending.newStudents, "new result")}. ${now}`;
  if (pending.raised > 0) return `${plural(pending.raised, "mark")} raised by rescans. ${now}`;
  return `${plural(pending.scans, "rescan")} received. No marks changed.`;
}

/** Keeps a test up to date, and works out what changed each time new results arrive. */
export function useLiveTest(initial: LiveTest) {
  const router = useRouter();
  const [test, setTest] = useState(initial);
  const [change, setChange] = useState<Change | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const [connected, setConnected] = useState(true);
  const [announcement, setAnnouncement] = useState("");

  const held = useRef(initial);
  const pending = useRef<Pending | null>(null);
  const lastSpoken = useRef(0);
  const speakTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The server has just fetched these numbers, so they count as refreshed.
  useEffect(() => {
    setRefreshedAt(new Date());
    return () => clearTimeout(speakTimer.current);
  }, []);

  function speakSoon(news: Pending) {
    const waiting = pending.current;
    pending.current = {
      newStudents: (waiting?.newStudents ?? 0) + news.newStudents,
      raised: (waiting?.raised ?? 0) + news.raised,
      scans: (waiting?.scans ?? 0) + news.scans,
    };
    if (waiting) return; // a sentence is already on its way and will include this
    const speak = () => {
      setAnnouncement(announce(pending.current!, held.current));
      pending.current = null;
      lastSpoken.current = Date.now();
    };
    // The first change is announced at once. A busy stream is then grouped together.
    speakTimer.current = setTimeout(speak, Math.max(0, lastSpoken.current + ANNOUNCE_GAP_MS - Date.now()));
  }

  usePolling(async (signal) => {
    try {
      // The browser sends the version it holds, and gets a tiny "not modified" reply when nothing is new.
      const response = await fetch(`/api/results/${encodeURIComponent(initial.test_id)}/live`, {
        cache: "no-cache",
        signal,
      });
      if (response.status === 404) return router.refresh();
      if (!response.ok) throw new Error(`Unexpected status ${response.status}`);
      const next = (await response.json()) as LiveTest;
      const previous = held.current;
      if (next.version !== previous.version) {
        const seen = BigInt(previous.activity.at(-1)?.id ?? 0);
        const fresh = next.activity.filter((item) => BigInt(item.id) > seen);
        const news = {
          newStudents: Math.max(0, next.aggregate.count - previous.aggregate.count),
          raised: fresh.reduce((sum, item) => sum + item.raised, 0),
          scans: Math.max(0, next.scans.scans - previous.scans.scans),
        };
        held.current = next;
        setTest(next);
        setChange({
          ...news,
          key: next.version,
          at: new Date(),
          meanDelta: next.aggregate.mean - previous.aggregate.mean,
          binsBefore: previous.histogram.bins,
        });
        speakSoon(news);
      }
      setConnected(true);
      setRefreshedAt(new Date());
    } catch {
      if (!signal.aborted || signal.reason?.name === "TimeoutError") setConnected(false);
    }
  }, POLL_MS);

  return { test, change, refreshedAt, connected, announcement };
}
