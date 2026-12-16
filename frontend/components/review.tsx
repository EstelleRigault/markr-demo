"use client";

import { useEffect, useRef, useState } from "react";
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
  kept_available: number;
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

export function Review() {
  // Kept for this tab only, and forgotten when it closes.
  const [passcode, setPasscode] = useState<string | null>(null);
  useEffect(() => setPasscode(sessionStorage.getItem(KEY)), []);

  if (!passcode) {
    return (
      <SignIn
        onSignIn={(value) => {
          sessionStorage.setItem(KEY, value);
          setPasscode(value);
        }}
      />
    );
  }
  return (
    <Search
      passcode={passcode}
      onSignOut={() => {
        sessionStorage.removeItem(KEY);
        setPasscode(null);
      }}
    />
  );
}

function SignIn({ onSignIn }: { onSignIn: (passcode: string) => void }) {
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
          if (result === "denied") setProblem("That passcode isn't right. Check it and try again.");
          else if (result === "offline") setProblem("The results service isn't answering. Try again in a moment.");
          else onSignIn(passcode);
        }}
      >
        <label htmlFor="passcode">Staff passcode</label>
        <input id="passcode" name="passcode" type="password" autoComplete="current-password" required />
        <button type="submit" disabled={busy}>{busy ? "Checking…" : "Open review"}</button>
        {problem && <p role="alert" className="outcome bad">{problem}</p>}
      </form>
    </>
  );
}

function Search({ passcode, onSignOut }: { passcode: string; onSignOut: () => void }) {
  const [filters, setFilters] = useState<Filters>({ query: "", test_id: "", needs_checking: false });
  const [found, setFound] = useState<Found | null>(null);
  const [offline, setOffline] = useState(false);
  const [names, setNames] = useState(false);
  const signOut = useRef(onSignOut);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const result = await searchScans(passcode, filters);
      if (!current) return;
      if (result === "denied") return signOut.current();
      setOffline(result === "offline");
      if (result !== "offline") setFound(result);
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [filters, passcode]);

  const change = (part: Partial<Filters>) => setFilters((now) => ({ ...now, ...part }));

  return (
    <>
      <p className="lede">Every scan as it arrived. The highest mark for each student is the one that counts.</p>
      <div className="review-tools">
        <div>
          <label htmlFor="who">Student number or surname</label>
          <input id="who" type="search" autoComplete="off" value={filters.query} onChange={(e) => change({ query: e.target.value })} />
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
        {offline
          ? "The results service isn't answering."
          : found && (found.students.length === 0
            ? "No scans match."
            : `${found.more ? "First " : ""}${plural(found.students.length, "student")}${found.more ? ". Search to narrow this down." : ""}`)}
      </p>

      <ul className="review-list">
        {found?.students.map((student) => (
          <li key={`${student.test_id} ${student.student_number}`} className="panel">
            <div className="review-head">
              <h2>Student {student.student_number}</h2>
              <p>
                Test {student.test_id}, counted as <strong>{student.kept_obtained} out of {student.kept_available}</strong>
              </p>
              {student.names_differ && <b className="to-check">Names differ</b>}
            </div>
            <div className="review-scroll">
              <table>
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
                    <tr key={i} data-counted={scan.counted || undefined}>
                      <td>{when(scan.scanned_on)}</td>
                      <td>
                        {names
                          ? [scan.first_name, scan.last_name].filter(Boolean).join(" ") || "Not given"
                          : <span className="muted">Hidden</span>}
                      </td>
                      <td>{scan.obtained} out of {scan.available}</td>
                      <td>
                        {scan.tallied_obtained === null
                          ? <span className="muted">Not checked</span>
                          : `${scan.tallied_obtained} out of ${scan.tallied_available}`}
                        {scan.check_status === "differs" && <b className="to-check">Doesn&apos;t match</b>}
                      </td>
                      <td>{scan.counted ? <strong>Counted</strong> : <span className="muted">Not used</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function when(value: string | null): string {
  if (!value) return "Not given";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" });
}
