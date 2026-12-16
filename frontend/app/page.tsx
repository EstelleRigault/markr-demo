import { LiveNow } from "@/components/live-now";
import { Uploader } from "@/components/uploader";
import { load } from "@/lib/backend";
import type { Snapshot } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Upload exam results" };

export default async function UploadPage() {
  const newest = await load<{ tests: Snapshot[] }>("/tests/overview?limit=2");
  return (
    <div className="page">
      <h1>Upload exam results</h1>
      <p className="lede">
        Send a results file from a grading machine. It appears on the live dashboards a few seconds later.
      </p>
      <div className="upload-layout">
        <Uploader />
        <div className="upload-side">
          <LiveNow initial={newest.state === "ok" ? newest.data.tests : []} />
          <section className="how" aria-labelledby="how-heading">
            <h2 id="how-heading">How it works</h2>
            <ol>
              <li><strong>Add one XML file.</strong> Use the file exactly as the grading machine made it. It can hold any number of results.</li>
              <li><strong>We check all of it.</strong> If any record has a problem, the whole file is rejected and nothing is saved.</li>
              <li><strong>Rescans are merged.</strong> If a student was scanned more than once, their highest mark counts.</li>
              <li><strong>Dashboards update.</strong> Anyone watching the test sees the new results within seconds.</li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
