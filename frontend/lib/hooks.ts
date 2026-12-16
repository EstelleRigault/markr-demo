"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Snapshot } from "./types";

const ROLL_MS = 900;

/** True when the visitor has asked their device for less movement. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
}

/** Runs a task, waits, then runs it again. Also runs straight away when a hidden tab comes back. */
export function usePolling(task: (signal: AbortSignal) => Promise<void>, everyMs: number, startNow = false): void {
  const latest = useRef(task);
  useEffect(() => {
    latest.current = task;
  });

  useEffect(() => {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      clearTimeout(timer);
      await latest.current(AbortSignal.any([stop.signal, AbortSignal.timeout(8000)])).catch(() => undefined);
      running = false;
      if (!stop.signal.aborted) timer = setTimeout(run, everyMs);
    };
    const onVisible = () => {
      if (!document.hidden) void run();
    };
    timer = setTimeout(run, startNow ? 0 : everyMs);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [everyMs, startNow]);
}

/** The most recently updated tests. The API leaves out groups small enough to identify someone. */
export function useRecentTests(limit: number, initial: Snapshot[] | null = null): Snapshot[] | null {
  const [tests, setTests] = useState(initial);
  usePolling(async (signal) => {
    const response = await fetch(`/api/tests/overview?limit=${limit}`, { cache: "no-store", signal });
    if (response.ok) setTests((await response.json()).tests);
  }, 4000, initial === null);
  return tests;
}

/** A number that rolls to its new value. It never animates on first load. */
export function useRolling(target: number): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (reduced) {
      current.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, (now - start) / ROLL_MS);
      current.current = progress === 1 ? target : from + (target - from) * (1 - (1 - progress) ** 3);
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return shown;
}
