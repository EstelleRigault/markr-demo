import { Review } from "@/components/review";

export const metadata = { title: "Review scans" };

type Props = { searchParams: Promise<{ test?: string | string[]; check?: string }> };

/** Other pages link here with ?test= and ?check=1 to show one test's scans to check. */
export default async function ReviewPage({ searchParams }: Props) {
  const { test, check } = await searchParams;
  const start = { query: "", test_id: String(test ?? ""), needs_checking: check === "1" };
  return (
    <div className="page">
      <h1>Review scans</h1>
      <Review key={JSON.stringify(start)} start={start} />
    </div>
  );
}
