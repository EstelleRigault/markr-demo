"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clock, fileSize, plural, testPath, whole } from "@/lib/format";
import { inspect, type Inspection } from "@/lib/inspect";

type Phase =
  | { name: "ready" }
  | { name: "sending"; progress: number }
  | { name: "checking" }
  | { name: "finished"; reply: Reply; seconds: number; fileName: string; testIds: string[] };

interface Entry {
  id: number;
  fileName: string;
  at: Date;
  reply: Reply;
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

const failures = {
  rejected: {
    label: "Rejected",
    heading: "Upload rejected",
    advice: "Nothing from this file was saved. Fix the file or scan the papers again, then try again.",
  },
  unknown: {
    label: "Not confirmed",
    heading: "Upload not confirmed",
    advice: "We can't tell whether this file was saved. It's safe to send it again: nothing is counted twice.",
  },
};

function describe(reply: Reply): string {
  if (reply.kind === "accepted") return `${plural(reply.imported, "record")} imported`;
  return reply.kind === "rejected" ? reply.message : "We lost contact with the results service";
}

const duration = (value: number) => (value < 0.1 ? "under 0.1 seconds" : `${value.toFixed(1)} seconds`);

export function Uploader() {
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false); // stops a second submit before the button has had time to turn off
  const latestFile = useRef<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [look, setLook] = useState<Inspection | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "ready" });
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [dragging, setDragging] = useState(false);

  const busy = phase.name === "sending" || phase.name === "checking";
  const empty = file !== null && file.size === 0;
  const reply = phase.name === "finished" ? phase.reply : null;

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
    setPhase({
      name: "finished",
      reply,
      seconds: (performance.now() - started) / 1000,
      fileName: file.name,
      testIds: look?.testIds ?? [],
    });
    setEntries((previous) => [{ id: previous.length, fileName: file.name, at: new Date(), reply }, ...previous]);
    if (reply.kind === "accepted") clear();
  }

  return (
    <div className="upload-main">
      <form className="upload-form" onSubmit={upload}>
        <div
          className="drop"
          data-dragging={dragging || undefined}
          data-chosen={file !== null || undefined}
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

        {note && <p>{note}</p>}

        <div className="send-row">
          {file ? (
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
          ) : (
            <span className="muted">{!reply && "Choose a file first"}</span>
          )}
          {file && (
            <button type="button" className="quiet" onClick={() => { clear(); setPhase({ name: "ready" }); }} disabled={busy}>
              Remove
            </button>
          )}
          <button type="submit" className="send" disabled={!file || empty || busy}>
            {busy ? "Uploading…" : "Upload"}
          </button>
        </div>
        {empty && <p>This file is empty. Choose a different one.</p>}
        {look?.warning && <p>{look.warning}</p>}

        {phase.name !== "ready" && <Progress phase={phase} />}

        {/* Success is a polite status, and is always on the page so screen readers notice it fill. */}
        <div role="status" className="outcome-slot">
          {phase.name === "finished" && phase.reply.kind === "accepted" && (
            <p className="outcome">
              <strong>{describe(phase.reply)}</strong> in {duration(phase.seconds)}
            </p>
          )}
        </div>
        {phase.name === "finished" && phase.reply.kind === "accepted" && (
          <div className="after">
            <p className="muted">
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
        {reply && reply.kind !== "accepted" && (
          <div role="alert" className="outcome bad">
            <strong>{failures[reply.kind].heading}</strong>
            <p>{describe(reply)}.</p>
            <p>{failures[reply.kind].advice}</p>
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
                <span className="muted">{describe(entry.reply)}</span>
                <span data-result={entry.reply.kind === "accepted" ? "good" : "bad"}>
                  {entry.reply.kind === "accepted" ? "Accepted" : failures[entry.reply.kind].label}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Progress({ phase }: { phase: Exclude<Phase, { name: "ready" }> }) {
  const current = { sending: 0, checking: 1, finished: 2 }[phase.name];
  const finished = phase.name === "finished";
  const failure = finished && phase.reply.kind !== "accepted" ? failures[phase.reply.kind] : null;
  const share = phase.name === "sending" ? Math.round(phase.progress * 100) : 100;
  return (
    <div className="progress" data-failed={failure ? "" : undefined}>
      <ol>
        {["Sending", "Checking and saving", failure?.label ?? "Finished"].map((step, i) => (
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
        <Stopwatch stoppedAt={finished ? phase.seconds : null} />
      </p>
    </div>
  );
}

/** Not a live region, so screen readers never hear it tick. */
function Stopwatch({ stoppedAt }: { stoppedAt: number | null }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (stoppedAt !== null) return;
    const started = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - started) / 1000), 100);
    return () => clearInterval(timer);
  }, [stoppedAt]);
  const value = stoppedAt ?? elapsed;
  return <>{value.toFixed(stoppedAt !== null && value < 1 ? 2 : 1)}s</>;
}
