import { createHash } from "node:crypto";
import { SaxesParser } from "saxes";

/** One scanned paper, exactly as the grading machine described it. */
export interface Scan {
  testId: string;
  studentNumber: string;
  firstName: string | null;
  lastName: string | null;
  scannedOn: string | null;
  obtained: number;
  available: number;
  talliedObtained: number | null;
  talliedAvailable: number | null;
  check: "matched" | "differs" | "unchecked";
  fingerprint: string;
}

/** A problem with the document itself. The message is safe to show to the sender. */
export class DocumentError extends Error {}

type Attributes = Record<string, string>;

/** What we've read of a record so far. It becomes a Scan once it's complete and valid. */
interface Draft {
  scannedOn: string | null;
  fields: Map<string, string>;
  summary: Attributes | null;
  answers: Attributes[];
}

const FIELDS = ["first-name", "last-name", "student-number", "test-id"];
const MAX_ID_LENGTH = 200;

/** Reads a whole results document, or throws a DocumentError at the first problem. */
export function parseResults(document: Buffer): Scan[] {
  // Blank space before the XML declaration is technically invalid but harmless.
  // trimStart also removes a byte-order mark, which some old software adds.
  const xml = decode(document).trimStart();
  if (xml === "") throw new DocumentError("The document is empty");

  const scans: Scan[] = [];
  const parser = new SaxesParser();
  let depth = 0; // 1 is the root, 2 is a record, 3 is a field within a record
  let draft: Draft | null = null;
  let text = "";
  const recordNumber = () => scans.length + 1;

  parser.on("error", () => {
    throw new DocumentError(`Invalid XML format (line ${parser.line}, column ${parser.column})`);
  });

  parser.on("opentag", ({ name, attributes }) => {
    depth += 1;
    if (depth === 1 && name !== "mcq-test-results") {
      throw new DocumentError(`Not an exam results document: expected <mcq-test-results> but found <${name.slice(0, 60)}>`);
    }
    if (depth === 2 && name === "mcq-test-result") {
      draft = { scannedOn: attributes["scanned-on"]?.trim() || null, fields: new Map(), summary: null, answers: [] };
    }
    if (depth === 3 && draft) {
      text = "";
      if (name === "answer") draft.answers.push(attributes);
      if (name === "summary-marks") {
        if (draft.summary) throw new DocumentError(`Record ${recordNumber()} has more than one <summary-marks>`);
        draft.summary = attributes;
      }
    }
  });

  const addText = (value: string) => {
    if (depth === 3) text += value;
  };
  parser.on("text", addText);
  parser.on("cdata", addText);

  parser.on("closetag", ({ name }) => {
    if (depth === 3 && draft && FIELDS.includes(name)) {
      if (draft.fields.has(name)) throw new DocumentError(`Record ${recordNumber()} has more than one <${name}>`);
      draft.fields.set(name, text.trim());
    }
    if (depth === 2 && draft) {
      scans.push(toScan(draft, recordNumber()));
      draft = null;
    }
    depth -= 1;
  });

  parser.write(xml).close();
  if (scans.length === 0) throw new DocumentError("The document contains no results");
  return scans;
}

/** Turns bytes into text. Old machines may not write UTF-8, so check what the XML declaration says. */
function decode(document: Buffer): string {
  const start = document.subarray(0, 256).toString("latin1");
  let encoding = /<\?xml[^>]*encoding=["']([\w.:-]+)["']/i.exec(start)?.[1] ?? "utf-8";
  if (start.startsWith("\xFF\xFE")) encoding = "utf-16le";
  if (start.startsWith("\xFE\xFF")) encoding = "utf-16be";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(document);
  } catch {
    throw new DocumentError(`Invalid XML format (the text isn't readable as ${encoding})`);
  }
}

/** Checks a record has everything we need and that its marks are possible. */
function toScan(draft: Draft, recordNumber: number): Scan {
  const reject = (problem: string): never => {
    throw new DocumentError(`Record ${recordNumber} ${problem}`);
  };
  const id = (field: string, label: string): string => {
    const value = draft.fields.get(field);
    if (!value) return reject(`is missing its ${label}`);
    return value.length > MAX_ID_LENGTH ? reject(`has a ${label} that is too long`) : value;
  };
  const marks = (attribute: string, label: string): number => {
    const value = draft.summary?.[attribute];
    if (!value?.trim()) return reject(`is missing its ${label}`);
    return toMarks(value) ?? reject(`has ${label} that are not a whole number of zero or more`);
  };

  const studentNumber = id("student-number", "student number");
  const testId = id("test-id", "test ID");
  if (!draft.summary) reject("is missing its summary marks");
  const available = marks("available", "marks available");
  const obtained = marks("obtained", "marks obtained");
  if (available === 0) reject("has zero marks available");
  if (obtained > available) reject(`has more marks obtained (${obtained}) than marks available (${available})`);

  const talliedObtained = tally(draft.answers, "marks-awarded");
  const talliedAvailable = tally(draft.answers, "marks-available");
  const scan = {
    testId,
    studentNumber,
    firstName: draft.fields.get("first-name") || null,
    lastName: draft.fields.get("last-name") || null,
    scannedOn: draft.scannedOn,
    obtained,
    available,
    talliedObtained,
    talliedAvailable,
  };
  return {
    ...scan,
    check: compare(scan),
    // The same scan sent twice has the same fingerprint, so it's stored once.
    // Changing the order of the fields above would change every fingerprint.
    fingerprint: createHash("sha256").update(JSON.stringify(Object.values(scan))).digest("hex"),
  };
}

function toMarks(value: string | undefined): number | null {
  const trimmed = value?.trim() ?? "";
  return /^\d{1,9}$/.test(trimmed) ? Number(trimmed) : null;
}

/** Adds up one attribute across the answers, or gives null if there are none or any can't be read. */
function tally(answers: Attributes[], attribute: string): number | null {
  let total = 0;
  for (const answer of answers) {
    const marks = toMarks(answer[attribute]);
    if (marks === null) return null;
    total += marks;
  }
  return answers.length > 0 ? total : null;
}

/** The brief says to trust the summary marks, so this only flags a difference. It never changes a score. */
function compare(scan: Pick<Scan, "obtained" | "available" | "talliedObtained" | "talliedAvailable">): Scan["check"] {
  if (scan.talliedObtained === null || scan.talliedAvailable === null) return "unchecked";
  return scan.talliedObtained === scan.obtained && scan.talliedAvailable === scan.available ? "matched" : "differs";
}
