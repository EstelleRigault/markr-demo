"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { percent, plural } from "./format";
import { useAnnouncement, usePolling } from "./hooks";
import type { LiveTest } from "./types";

const POLL_MS = 2000;

/** The latest update, with the numbers from just before it so views can show what moved. */
export interface Change {
  key: string;
  newStudents: number;
  previous: LiveTest;
}

/** What has arrived since we last told screen readers. */
interface News {
  newStudents: number;
  raised: number;
  scans: number;
}

/** One short sentence for screen readers. */
function describe(pending: News, test: LiveTest): string {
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
  const { announcement, announce } = useAnnouncement();

  const held = useRef(initial);
  const pending = useRef<News | null>(null);

  // The server has just fetched these numbers, so they count as refreshed.
  useEffect(() => setRefreshedAt(new Date()), []);

  function speakSoon(news: News) {
    const waiting = pending.current;
    pending.current = {
      newStudents: (waiting?.newStudents ?? 0) + news.newStudents,
      raised: (waiting?.raised ?? 0) + news.raised,
      scans: (waiting?.scans ?? 0) + news.scans,
    };
    announce(() => {
      const sentence = describe(pending.current!, held.current);
      pending.current = null;
      return sentence;
    });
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
        setChange({ key: next.version, newStudents: news.newStudents, previous });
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
