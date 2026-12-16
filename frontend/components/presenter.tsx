"use client";

import Link from "next/link";
import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { testPath } from "@/lib/format";
import { useReducedMotion } from "@/lib/hooks";

interface Presenter {
  presenting: boolean;
  /** Presenting, with pages or views changing by themselves. */
  playing: boolean;
  setPlaying: (next: boolean | ((now: boolean) => boolean)) => void;
  /** The test opened most recently, so the big screen can jump back to it. */
  lastTest: string | null;
  setLastTest: (testId: string) => void;
  start: () => void;
  stop: () => void;
}

const PresenterContext = createContext<Presenter | null>(null);

export function usePresenter(): Presenter {
  return use(PresenterContext)!;
}

/** Full screen with larger type. It lives in the layout, so it carries on from page to page. */
export function PresenterProvider({ children }: { children: React.ReactNode }) {
  const [presenting, setPresenting] = useState(false);
  const [autoplay, setPlaying] = useState(false);
  const [lastTest, setLastTest] = useState<string | null>(null);
  const reduced = useReducedMotion();

  const start = useCallback(() => {
    setPresenting(true);
    setPlaying(!reduced);
    // Some browsers refuse full screen. The larger layout works either way.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, [reduced]);
  const stop = useCallback(() => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);

  useEffect(() => {
    if (!presenting) return;
    const onFullscreen = () => !document.fullscreenElement && stop();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && stop();
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onKey);
    };
  }, [presenting, stop]);

  const value = useMemo(
    () => ({ presenting, playing: presenting && autoplay, setPlaying, lastTest, setLastTest, start, stop }),
    [presenting, autoplay, lastTest, start, stop],
  );
  return <PresenterContext value={value}>{children}</PresenterContext>;
}

/**
 * The line in the bottom corner of every page that can be presented. It starts presenting, then
 * fades back to hold the few controls the big screen needs. `plays` is for pages that change by themselves.
 */
export function PresenterBar({ page, plays = false }: { page: "tally" | "tests" | "test"; plays?: boolean }) {
  const { presenting, playing, setPlaying, lastTest, start, stop } = usePresenter();

  const bar = useRef<HTMLDivElement>(null);

  // Only pages with this bar get the big-screen layout, so there's always a way out of it.
  useLayoutEffect(() => {
    if (!presenting) return;
    document.documentElement.setAttribute("data-presenting", "");
    return () => document.documentElement.removeAttribute("data-presenting");
  }, [presenting]);

  // Starting or stopping removes the button that was pressed. Keep the keyboard here instead of losing its place.
  useEffect(() => {
    if (!presenting) return;
    const element = bar.current;
    element?.focus({ preventScroll: true });
    return () => element?.focus({ preventScroll: true });
  }, [presenting]);

  if (!presenting) {
    return (
      <div className="presenter-bar" ref={bar} tabIndex={-1}>
        <button type="button" className="presenter-start" data-track="present" onClick={start}>Switch to presentation mode</button>
      </div>
    );
  }
  return (
    <div className="presenter-bar" ref={bar} tabIndex={-1} role="group" aria-label="Presenting">
      {page !== "tally" && <Link href="/tally-room">Tally Room</Link>}
      {page !== "tests" && <Link href="/tests">Tests</Link>}
      {page !== "test" && lastTest && <Link href={testPath(lastTest)}>Test {lastTest}</Link>}
      {plays && <button type="button" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>}
      <button type="button" onClick={stop}>Exit</button>
    </div>
  );
}
