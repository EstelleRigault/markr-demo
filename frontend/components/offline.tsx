"use client";

import { useRouter } from "next/navigation";
import { usePolling } from "@/lib/hooks";

/** Always on the page and empty until it's needed, so screen readers notice it fill. */
export function ConnectionNotice({ connected }: { connected: boolean }) {
  return (
    <div aria-live="polite">
      {!connected && (
        <p className="notice">
          <strong>Connection lost.</strong> These are the last numbers we received. We&apos;re still trying.
        </p>
      )}
    </div>
  );
}

export function Offline({ heading }: { heading: string }) {
  const router = useRouter();
  usePolling(async () => router.refresh(), 4000);
  return (
    <div className="page">
      <h1>{heading}</h1>
      <p className="lede">The results service isn&apos;t answering. This page keeps trying and will fill in by itself.</p>
    </div>
  );
}
