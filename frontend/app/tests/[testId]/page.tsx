import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { Offline } from "@/components/offline";
import { load } from "@/lib/backend";
import type { LiveTest } from "@/lib/types";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ testId: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: `Test ${decodeURIComponent((await params).testId)}` };
}

export default async function TestPage({ params }: Props) {
  const testId = decodeURIComponent((await params).testId);
  const loaded = await load<LiveTest>(`/results/${encodeURIComponent(testId)}/live`);
  if (loaded.state === "missing") notFound();
  if (loaded.state === "offline") return <Offline heading={`Test ${testId}`} />;
  return <Dashboard key={testId} initial={loaded.data} />;
}
