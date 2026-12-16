"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TALLY_SECONDS, type Tally } from "./types";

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

/**
 * Runs a task, waits, then runs it again. Also runs straight away when a hidden tab
 * comes back, or when `restartOn` changes.
 */
export function usePolling(
  task: (signal: AbortSignal) => Promise<void>,
  everyMs: number,
  startNow = false,
  restartOn: unknown = null,
): void {
  const started = useRef(false);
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
    timer = setTimeout(run, startNow || started.current ? 0 : everyMs);
    started.current = true;
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [everyMs, startNow, restartOn]);
}

/** Overall totals and some tests. Without a page, that's the ones with the newest results. */
export function useTally(limit: number, page: number | null = null, initial: Tally | null = null) {
  const [tally, setTally] = useState(initial);
  const [connected, setConnected] = useState(true);
  usePolling(async (signal) => {
    const response = await fetch(`/api/tally?limit=${limit}${page ? `&page=${page}` : ""}`, { cache: "no-store", signal }).catch(() => null);
    if (signal.aborted && !response) return;
    setConnected(response?.ok ?? false);
    if (response?.ok) setTally(await response.json());
  }, TALLY_SECONDS * 1000, initial === null, page);
  return { tally, connected };
}

/** Full screen with larger type. It carries over when a link leads to another page that uses it. */
export function usePresenter() {
  const [presenting, setPresenting] = useState(false);

  const present = useCallback(() => {
    setPresenting(true);
    // Some browsers refuse full screen. The larger layout works either way.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);
  const stop = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  useEffect(() => setPresenting(document.fullscreenElement !== null), []);
  useEffect(() => {
    if (!presenting) return;
    const onFullscreen = () => !document.fullscreenElement && stop();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && stop();
    document.documentElement.setAttribute("data-presenting", "");
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.removeAttribute("data-presenting");
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onKey);
    };
  }, [presenting, stop]);

  return { presenting, present, stop };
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
