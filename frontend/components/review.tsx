"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { plural } from "@/lib/format";

interface Scan {
  first_name: string | null;
  last_name: string | null;
  scanned_on: string | null;
  obtained: number;
  available: number;
  tallied_obtained: number | null;
  tallied_available: number | null;
  check_status: "matched" | "differs" | "unchecked";
  counted: boolean;
}

interface Student {
  test_id: string;
  student_number: string;
  kept_obtained: number;
  names_differ: boolean;
  scans: Scan[];
}

interface Found {
  students: Student[];
  more: boolean;
}

interface Filters {
  query: string;
  test_id: string;
  needs_checking: boolean;
}

const KEY = "staff-passcode";

async function searchScans(passcode: string, filters: Filters): Promise<Found | "denied" | "offline"> {
  try {
    const response = await fetch("/api/scans/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${passcode}` },
      body: JSON.stringify(filters),
    });
    if (response.status === 401) return "denied";
    return response.ok ? ((await response.json()) as Found) : "offline";
  } catch {
    return "offline";
  }
}

export function Review({ start }: { start: Filters }) {
  // Kept for this tab only, and forgotten when it closes.
  const [passcode, setPasscode] = useState<string | null>(null);
  useEffect(() => setPasscode(sessionStorage.getItem(KEY)), []);
  // Signing in or out replaces what's on the page, so the keyboard moves to the first field of what's new.
  const [moveFocus, setMoveFocus] = useState(false);
  const signOut = useCallback(() => {
    sessionStorage.removeItem(KEY);
    setMoveFocus(true);
    setPasscode(null);
  }, []);

  if (!passcode) {
    return (
      <SignIn
        autoFocus={moveFocus}
        onSignIn={(value) => {
          sessionStorage.setItem(KEY, value);
          setMoveFocus(true);
          setPasscode(value);
        }}
      />
    );
  }
  return (
    <Search autoFocus={moveFocus} start={start} passcode={passcode} onSignOut={signOut} />
  );
}

function SignIn({ autoFocus, onSignIn }: { autoFocus: boolean; onSignIn: (passcode: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p className="lede">For staff following up a question about a paper. It shows student details, so it needs the staff passcode.</p>
      <form
        className="panel sign-in"
        onSubmit={async (event) => {
          event.preventDefault();
          const passcode = String(new FormData(event.currentTarget).get("passcode") ?? "");
          setBusy(true);
          setProblem("");
          const result = await searchScans(passcode, { query: "", test_id: "", needs_checking: true });
          setBusy(false);
          if (result !== "denied" && result !== "offline") return onSignIn(passcode);
          setProblem(result === "denied"
            ? "That passcode isn't right. Check it and try again."
            : "The results service isn't answering. Try again in a moment.");
          input.current?.focus();
        }}
      >
        <label htmlFor="passcode">Staff passcode</label>
        <input
          ref={input}
          id="passcode"
          name="passcode"
          type="password"
          autoComplete="current-password"
          required
          autoFocus={autoFocus}
          aria-invalid={problem !== ""}
          aria-describedby={problem ? "passcode-problem" : undefined}
        />
        <button type="submit" disabled={busy}>{busy ? "Checking…" : "Open review"}</button>
        {problem && <p role="alert" id="passcode-problem" className="outcome bad">{problem}</p>}
      </form>
    </>
  );
}

function Search({ autoFocus, start, passcode, onSignOut }: {
  autoFocus: boolean;
  start: Filters;
  passcode: string;
  onSignOut: () => void;
}) {
  const [filters, setFilters] = useState(start);
  const [found, setFound] = useState<(Found & { filters: Filters }) | null>(null);
  const [offline, setOffline] = useState(false);
  const [names, setNames] = useState(false);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const result = await searchScans(passcode, filters);
      if (!current) return;
      if (result === "denied") return onSignOut();
      setOffline(result === "offline");
      if (result !== "offline") setFound({ ...result, filters });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [filters, passcode, onSignOut]);

  const change = (part: Partial<Filters>) => setFilters((now) => ({ ...now, ...part }));

  return (
    <>
      <p className="lede">The score always comes from the summary marks, using the highest if a student was scanned more than once. Adding up the answers is only a check, and never changes a score.</p>
      <div className="review-tools">
        <div>
          <label htmlFor="who">Student number or surname</label>
          <input id="who" type="search" autoFocus={autoFocus} autoComplete="off" value={filters.query} onChange={(e) => change({ query: e.target.value })} />
        </div>
        <div>
          <label htmlFor="which">Test ID</label>
          <input id="which" type="search" autoComplete="off" value={filters.test_id} onChange={(e) => change({ test_id: e.target.value })} />
        </div>
        <label className="check">
          <input type="checkbox" checked={filters.needs_checking} onChange={(e) => change({ needs_checking: e.target.checked })} />
          Only scans to check
        </label>
        <label className="check">
          <input type="checkbox" role="switch" checked={names} onChange={(e) => setNames(e.target.checked)} />
          Show names
        </label>
        <button type="button" className="quiet" onClick={onSignOut}>Lock</button>
      </div>

      <p role="status" className="review-count">
        {offline ? "The results service isn't answering." : found && summary(found, found.filters)}
      </p>

      {found !== null && found.students.length > 0 && (
        <p className="review-labels" aria-hidden="true">
          Student
          <span><i>Scanned</i><i>Name</i><i>Summary marks</i><i>Answers add up to</i><i>Result</i></span>
        </p>
      )}
      <ul className="review-list">
        {found?.students.map((student) => (
          <StudentCard key={`${student.test_id} ${student.student_number}`} student={student} names={names} />
        ))}
      </ul>
    </>
  );
}

/** Every scan for one student in one test, side by side. */
function StudentCard({ student, names }: { student: Student; names: boolean }) {
  const heading = useId();
  return (
    <li>
      <div>
        <h2 id={heading}>Student {student.student_number}</h2>
        <p className="muted">Test {student.test_id}</p>
      </div>
      <div>
        <table aria-labelledby={heading}>
          <thead>
            <tr>
              <th scope="col">Scanned</th>
              <th scope="col">Name</th>
              <th scope="col">Summary marks</th>
              <th scope="col">Answers add up to</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {student.scans.map((scan, i) => (
              <tr key={i}>
                <td data-label="Scanned">{when(scan.scanned_on)}</td>
                <td data-label="Name">
                  {names
                    ? [scan.first_name, scan.last_name].filter(Boolean).join(" ") || "Not given"
                    : <span className="muted">Hidden</span>}
                </td>
                <td data-label="Summary marks">
                  <i className="bubble" data-filled={scan.counted || undefined} aria-hidden="true" />
                  {scan.counted ? <strong>{outOf(scan.obtained, scan.available)}</strong> : outOf(scan.obtained, scan.available)}
                </td>
                <td data-label="Answers add up to">
                  {scan.check_status === "unchecked"
                    ? <span className="muted">Can&apos;t be checked</span>
                    : <span data-differs={scan.check_status === "differs" || undefined}>{outOf(scan.tallied_obtained, scan.tallied_available)}</span>}
                </td>
                <td data-label="Result">
                  {scan.counted
                    ? "Used for the score"
                    : <span className="muted">Not used, {scan.obtained < student.kept_obtained ? "lower" : "same"} mark</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {problems(student).map(({ title, detail }) => (
          <p key={title} className="review-problem"><strong>{title}.</strong> {detail}</p>
        ))}
      </div>
    </li>
  );
}

const outOf = (obtained: number | null, available: number | null) => `${obtained} out of ${available}`;

/** What staff should look into, and what we did about it in the meantime. */
function problems({ scans, names_differ }: Student): { title: string; detail: string }[] {
  const found = [];
  const used = scans.find((scan) => scan.counted);
  if (used?.check_status === "differs") {
    found.push({
      title: "Doesn't match",
      detail: `The summary says ${outOf(used.obtained, used.available)}, but the answers add up to ${outOf(used.tallied_obtained, used.tallied_available)}. We used the summary.`,
    });
  } else if (scans.some((scan) => scan.check_status === "differs")) {
    found.push({ title: "Doesn't match", detail: "The answers don't add up to the summary on a scan below, but the score came from a different scan." });
  }
  if (names_differ) found.push({ title: "Names differ", detail: "Check that these scans belong to the same student." });
  return found;
}

function summary({ students, more }: Found, { query, test_id, needs_checking }: Filters): string {
  if (students.length === 0) {
    const searching = query.trim() || test_id.trim();
    if (searching) return "No scans match.";
    return needs_checking ? "No scans need checking." : "No scans yet. They appear here once results are uploaded.";
  }
  const count = plural(students.length, "student");
  return more ? `First ${count}. Search to narrow this down.` : count;
}

function when(value: string | null): string {
  if (!value) return "Not given";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" });
}
