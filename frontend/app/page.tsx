import { Uploader } from "@/components/uploader";

export const metadata = { title: "Upload exam results" };

export default function UploadPage() {
  return (
    <div className="page">
      <h1>Upload exam results</h1>
      <p className="lede">
        Send a results file from a grading machine. It appears on the live dashboards a few seconds later.
      </p>
      <Uploader />
    </div>
  );
}
