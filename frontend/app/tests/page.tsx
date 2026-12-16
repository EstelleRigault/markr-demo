import { Offline } from "@/components/offline";
import { TestList } from "@/components/test-list";
import { load } from "@/lib/backend";
import { byTestId } from "@/lib/format";
import type { TestSummary } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tests" };

// Enough to fill any screen. The browser adds the rest straight afterwards.
const FIRST_ROWS = 100;

export default async function TestsPage() {
  const loaded = await load<{ tests: TestSummary[] }>("/tests");
  if (loaded.state !== "ok") return <Offline heading="Tests" />;
  const tests = loaded.data.tests.sort((a, b) => byTestId(a.test_id, b.test_id));
  return <TestList first={tests.slice(0, FIRST_ROWS)} total={tests.length} />;
}
