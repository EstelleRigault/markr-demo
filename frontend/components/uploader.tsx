"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clock, fileSize, plural, testPath, whole } from "@/lib/format";
import { inspect, type Inspection } from "@/lib/inspect";

type Phase =
  | { name: "ready" }
  | { name: "sending"; progress: number }
  | { name: "checking" }
  | { name: "done"; imported: number; seconds: number; fileName: string; testIds: string[] }
  | { name: "failed"; message: string; advice: string; seconds: number; unsure: boolean };

interface Entry {
  id: number;
  fileName: string;
  at: Date;
  ok: boolean;
  unsure: boolean;
  detail: string;
}

type Reply =
  | { kind: "accepted"; imported: number }
  | { kind: "rejected"; message: string }
  | { kind: "unknown" };

/** fetch can't report how much of a file has been sent, so this uses XMLHttpRequest. */
function send(file: File, onProgress: (share: number) => void, onSent: () => void): Promise<Reply> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/import");
    request.setRequestHeader("Content-Type", "text/xml+markr");
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    request.upload.onload = onSent;
    request.onerror = () => resolve({ kind: "unknown" });
    request.onload = () => {
      let body: { imported?: unknown; error?: unknown } = {};
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // Not our API's answer, so fall through to "unknown".
      }
      if (request.status === 200 && typeof body.imported === "number") {
        resolve({ kind: "accepted", imported: body.imported });
      } else if (request.status === 400 && typeof body.error === "string") {
        resolve({ kind: "rejected", message: body.error });
      } else {
        resolve({ kind: "unknown" });
      }
    };
    request.send(file);
  });
}

const seconds = (value: number) => (value < 0.1 ? "under 0.1 seconds" : `${value.toFixed(1)} seconds`);

export function Uploader() {
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const latestFile = useRef<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [look, setLook] = useState<Inspection | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "ready" });
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [dragging, setDragging] = useState(false);

  const busy = phase.name === "sending" || phase.name === "checking";
  const empty = file !== null && file.size === 0;

  function choose(files: FileList | null) {
    if (busy) return;
    if (files && files.length > 1) {
      setNote(`You dropped ${files.length} files. Add one at a time, so each gets its own clear result.`);
      return;
    }
    const next = files?.[0] ?? null;
    setNote("");
    latestFile.current = next;
    setFile(next);
    setLook(null);
    setPhase({ name: "ready" });
    if (next && next.size > 0) {
      inspect(next).then(
        (result) => latestFile.current === next && setLook(result),
        () => undefined,
      );
    }
  }

  function clear() {
    if (input.current) input.current.value = "";
    setFile(null);
    setLook(null);
  }

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    if (!file || empty || sending.current) return;
    sending.current = true;
    const started = performance.now();
    setNote("");
    setPhase({ name: "sending", progress: 0 });
    const reply = await send(
      file,
      (progress) => setPhase({ name: "sending", progress }),
      () => setPhase({ name: "checking" }),
    );
    sending.current = false;
    const took = (performance.now() - started) / 1000;

    if (reply.kind === "accepted") {
      setPhase({
        name: "done",
        imported: reply.imported,
        seconds: took,
        fileName: file.name,
        testIds: look?.testIds ?? [],
      });
      clear();
    } else if (reply.kind === "rejected") {
      setPhase({
        name: "failed",
        message: reply.message,
        advice: "Nothing from this file was saved. Fix the file or scan the papers again, then try again.",
        seconds: took,
        unsure: false,
      });
    } else {
      setPhase({
        name: "failed",
        message: "We lost contact with the results service",
        advice: "We can't tell whether this file was saved. It's safe to send it again: nothing is counted twice.",
        seconds: took,
        unsure: true,
      });
    }
    setEntries((previous) => [
      {
        id: previous.length,
        fileName: file.name,
        at: new Date(),
        ok: reply.kind === "accepted",
        unsure: reply.kind === "unknown",
        detail:
          reply.kind === "accepted"
            ? `${plural(reply.imported, "record")} imported`
            : reply.kind === "rejected" ? reply.message : "Connection lost",
      },
      ...previous,
    ]);
  }

  return (
    <div className="upload-layout">
      <div className="upload-main">
        <form className="panel upload-form" onSubmit={upload}>
          <div
            className="drop"
            data-dragging={dragging || undefined}
            onDragEnter={(event) => event.preventDefault()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              choose(event.dataTransfer.files);
            }}
          >
            <label htmlFor="results-file">Exam results XML file</label>
            <p className="muted" id="results-hint">Drop it here, or choose it from your computer.</p>
            <input
              ref={input}
              id="results-file"
              type="file"
              accept=".xml,text/xml,application/xml"
              aria-describedby="results-hint"
              disabled={busy}
              onChange={(event) => choose(event.target.files)}
            />
          </div>

          {note && <p className="note">{note}</p>}

          {file && (
            <div className="chosen">
              <div>
                <strong>{file.name}</strong>
                <p className="muted">
                  {fileSize(file.size)}
                  {look && look.records > 0 && (
                    <>
                      {" "}with {plural(look.records, "record")} for{" "}
                      {look.testIds.length <= 3
                        ? `${look.testIds.length === 1 ? "test" : "tests"} ${look.testIds.join(", ")}`
                        : plural(look.testIds.length, "test")}
                    </>
                  )}
                </p>
              </div>
              <button type="button" className="quiet" onClick={() => { clear(); setPhase({ name: "ready" }); }} disabled={busy}>
                Remove
              </button>
            </div>
          )}
          {empty && <p className="note">This file is empty. Choose a different one.</p>}
          {look?.warning && <p className="note">{look.warning}</p>}

          <div className="send-row">
            <button type="submit" className="send" disabled={!file || empty || busy}>
              {busy ? "Uploading…" : "Upload"}
            </button>
            {!file && phase.name !== "done" && <span className="muted">Choose a file first</span>}
          </div>

          {phase.name !== "ready" && <Progress phase={phase} />}

          {/* Success is a polite status, and is always on the page so screen readers notice it fill. */}
          <div role="status" className="outcome-slot">
            {phase.name === "done" && (
              <p className="outcome good">
                <strong>{plural(phase.imported, "record")} imported</strong> in {seconds(phase.seconds)}
              </p>
            )}
          </div>
          {phase.name === "done" && (
            <div className="after">
              <p>
                From {phase.fileName}. Rescans are merged, so the number of students may be lower.
              </p>
              <p className="after-links">
                {phase.testIds.slice(0, 5).map((id) => (
                  <Link key={id} className="button-link" href={testPath(id)}>Watch test {id}</Link>
                ))}
                <button type="button" className="quiet" onClick={() => { setPhase({ name: "ready" }); input.current?.focus(); }}>
                  Add another file
                </button>
              </p>
            </div>
          )}

          {/* Failure interrupts. It's a separate channel from success. */}
          {phase.name === "failed" && (
            <div role="alert" className="outcome bad">
              <strong>{phase.unsure ? "Upload not confirmed" : "Upload rejected"}</strong>
              <p>{phase.message}.</p>
              <p>{phase.advice}</p>
            </div>
          )}
        </form>

        {entries.length > 0 && (
          <section className="session" aria-labelledby="session-heading">
            <h2 id="session-heading">This session</h2>
            <ul>
              {entries.map((entry) => (
                <li key={entry.id}>
                  <time dateTime={entry.at.toISOString()}>{clock(entry.at)}</time>
                  <strong>{entry.fileName}</strong>
                  <span data-result={entry.ok ? "good" : "bad"}>
                    {entry.ok ? "Accepted" : entry.unsure ? "Not confirmed" : "Rejected"}
                  </span>
                  <span className="muted">{entry.detail}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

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
  );
}

function Progress({ phase }: { phase: Exclude<Phase, { name: "ready" }> }) {
  const current = phase.name === "sending" ? 0 : phase.name === "checking" ? 1 : 2;
  const finished = current === 2;
  const ending = phase.name !== "failed" ? "Finished" : phase.unsure ? "Not confirmed" : "Rejected";
  const share = phase.name === "sending" ? Math.round(phase.progress * 100) : 100;
  return (
    <div className="progress" data-failed={phase.name === "failed" || undefined}>
      <ol>
        {["Sending", "Checking and saving", ending].map((step, i) => (
          <li key={i} data-state={i < current || finished ? "done" : i === current ? "now" : "next"}>
            <i aria-hidden="true" />
            {step}
            {i === 0 && <span className="muted"> {whole(share)}%</span>}
          </li>
        ))}
      </ol>
      <div className="meter" role="progressbar" aria-label="File sent" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ transform: `scaleX(${share / 100})` }} />
      </div>
      <p className="timer">
        <Stopwatch stoppedAt={"seconds" in phase ? phase.seconds : null} />
      </p>
    </div>
  );
}

/** Not a live region, so screen readers never hear it tick. */
function Stopwatch({ stoppedAt }: { stoppedAt: number | null }) {
  const started = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (stoppedAt !== null) return;
    started.current = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - started.current!) / 1000), 100);
    return () => clearInterval(timer);
  }, [stoppedAt]);
  const value = stoppedAt ?? elapsed;
  return <>{value.toFixed(stoppedAt !== null && value < 1 ? 2 : 1)}s</>;
}
