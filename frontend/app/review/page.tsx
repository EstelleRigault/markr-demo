import { Review } from "@/components/review";

export const metadata = { title: "Review scans" };

export default function ReviewPage() {
  return (
    <div className="page">
      <h1>Review scans</h1>
      <Review />
    </div>
  );
}
