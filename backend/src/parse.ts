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

const ROOT = "mcq-test-results";
const RECORD = "mcq-test-result";
const TEXT_FIELDS = new Set(["first-name", "last-name", "student-number", "test-id"]);
const MAX_ID_LENGTH = 200;

interface Draft {
  scannedOn: string | null;
  text: Map<string, string>;
  summary: { available?: string; obtained?: string } | null;
  answers: number;
  readableAnswers: boolean;
  talliedObtained: number;
  talliedAvailable: number;
}

function toMarks(value: string | undefined): number | null {
  const trimmed = value?.trim() ?? "";
  return /^\d{1,9}$/.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Reads a results document piece by piece, so a large file never has to sit in
 * memory as one string. Throws DocumentError at the first problem it finds.
 */
export class ResultsParser {
  readonly scans: Scan[] = [];
  private readonly parser = new SaxesParser();
  private readonly path: string[] = [];
  private draft: Draft | null = null;
  private text = "";
  private recordNumber = 0;
  private decoder: TextDecoder | null = null;
  private head: Buffer = Buffer.alloc(0);
  private atStart = true;

  constructor() {
    this.parser.on("error", () => {
      throw new DocumentError(
        `Invalid XML format (line ${this.parser.line}, column ${this.parser.column})`,
      );
    });
    this.parser.on("opentag", (tag) => this.open(tag.name, tag.attributes as Record<string, string>));
    this.parser.on("closetag", (tag) => this.close(tag.name));
    this.parser.on("text", (text) => this.addText(text));
    this.parser.on("cdata", (text) => this.addText(text));
  }

  write(chunk: Buffer): void {
    if (this.decoder) return this.feed(this.decode(chunk));
    // Old machines may not write UTF-8, so look at the XML declaration first.
    this.head = Buffer.concat([this.head, chunk]);
    if (this.head.length >= 256) this.startDecoding();
  }

  finish(): Scan[] {
    if (!this.decoder) this.startDecoding();
    this.feed(this.decode());
    if (this.atStart) throw new DocumentError("The document is empty");
    this.parser.close();
    if (this.scans.length === 0) throw new DocumentError("The document contains no results");
    return this.scans;
  }

  private startDecoding(): void {
    const declared = /^\s*(?:\xef\xbb\xbf)?\s*<\?xml[^>]*encoding=["']([\w.:-]+)["']/i.exec(
      this.head.subarray(0, 256).toString("latin1"),
    )?.[1];
    const [first, second] = this.head;
    const utf16 = first === 0xff && second === 0xfe ? "utf-16le" : first === 0xfe && second === 0xff ? "utf-16be" : null;
    try {
      this.decoder = new TextDecoder(utf16 ?? declared ?? "utf-8", { fatal: true });
    } catch {
      throw new DocumentError(`Unsupported text encoding: ${declared}`);
    }
    const head = this.head;
    this.head = Buffer.alloc(0);
    this.feed(this.decode(head));
  }

  private decode(chunk?: Buffer): string {
    try {
      return chunk ? this.decoder!.decode(chunk, { stream: true }) : this.decoder!.decode();
    } catch {
      throw new DocumentError("Invalid XML format (the text encoding is damaged)");
    }
  }

  private feed(text: string): void {
    // Blank space before the XML declaration is technically invalid but harmless.
    if (this.atStart) text = text.replace(/^[﻿\s]+/, "");
    if (!text) return;
    this.atStart = false;
    this.parser.write(text);
  }

  private open(name: string, attributes: Record<string, string>): void {
    this.path.push(name);
    const depth = this.path.length;
    if (depth === 1 && name !== ROOT) {
      throw new DocumentError(`Not an exam results document: expected <${ROOT}> but found <${name.slice(0, 60)}>`);
    }
    if (depth === 2 && name === RECORD) {
      this.recordNumber += 1;
      this.draft = {
        scannedOn: attributes["scanned-on"]?.trim() || null,
        text: new Map(),
        summary: null,
        answers: 0,
        readableAnswers: true,
        talliedObtained: 0,
        talliedAvailable: 0,
      };
    }
    if (depth !== 3 || !this.draft) return;
    this.text = "";
    if (name === "summary-marks") {
      if (this.draft.summary) this.reject("has more than one <summary-marks>");
      this.draft.summary = attributes;
    } else if (name === "answer") {
      const awarded = toMarks(attributes["marks-awarded"]);
      const available = toMarks(attributes["marks-available"]);
      this.draft.answers += 1;
      if (awarded === null || available === null) this.draft.readableAnswers = false;
      this.draft.talliedObtained += awarded ?? 0;
      this.draft.talliedAvailable += available ?? 0;
    }
  }

  private addText(text: string): void {
    if (this.draft && this.path.length === 3) this.text += text;
  }

  private close(name: string): void {
    const depth = this.path.length;
    this.path.pop();
    if (!this.draft) return;
    if (depth === 3 && TEXT_FIELDS.has(name)) {
      if (this.draft.text.has(name)) this.reject(`has more than one <${name}>`);
      this.draft.text.set(name, this.text.trim());
    }
    if (depth === 2 && name === RECORD) {
      this.scans.push(this.complete(this.draft));
      this.draft = null;
    }
  }

  private complete(draft: Draft): Scan {
    const id = (field: string, label: string): string => {
      const value = draft.text.get(field);
      if (!value) this.reject(`is missing its ${label}`);
      if (value.length > MAX_ID_LENGTH) this.reject(`has a ${label} that is too long`);
      return value;
    };
    const studentNumber = id("student-number", "student number");
    const testId = id("test-id", "test ID");
    if (!draft.summary) this.reject("is missing its summary marks");
    const marks = (value: string | undefined, label: string): number => {
      if (value === undefined || value.trim() === "") this.reject(`is missing its ${label}`);
      const parsed = toMarks(value);
      if (parsed === null) this.reject(`has ${label} that are not a whole number of zero or more`);
      return parsed;
    };
    const available = marks(draft.summary.available, "marks available");
    const obtained = marks(draft.summary.obtained, "marks obtained");
    if (available === 0) this.reject("has zero marks available");
    if (obtained > available) {
      this.reject(`has more marks obtained (${obtained}) than marks available (${available})`);
    }

    const checkable = draft.answers > 0 && draft.readableAnswers;
    const talliedObtained = checkable ? draft.talliedObtained : null;
    const talliedAvailable = checkable ? draft.talliedAvailable : null;
    const scan = {
      testId,
      studentNumber,
      firstName: draft.text.get("first-name") || null,
      lastName: draft.text.get("last-name") || null,
      scannedOn: draft.scannedOn,
      obtained,
      available,
      talliedObtained,
      talliedAvailable,
    };
    return {
      ...scan,
      check: !checkable
        ? "unchecked"
        : talliedObtained === obtained && talliedAvailable === available
          ? "matched"
          : "differs",
      // The same scan sent twice has the same fingerprint, so it is stored once.
      fingerprint: createHash("sha256").update(JSON.stringify(Object.values(scan))).digest("hex"),
    };
  }

  private reject(problem: string): never {
    throw new DocumentError(`Record ${this.recordNumber} ${problem}`);
  }
}
