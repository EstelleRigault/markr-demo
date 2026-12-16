"use client";

import { useRouter } from "next/navigation";
import { usePolling } from "@/lib/hooks";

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
