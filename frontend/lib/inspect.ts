export interface Inspection {
  records: number;
  testIds: string[];
  warning: string | null;
}

const OVERLAP = 300;

/**
 * A quick look inside a file before it's sent, so people can spot the wrong one.
 * It never decides whether a file is valid: only the API does that.
 */
export async function inspect(file: File): Promise<Inspection> {
  const testIds = new Set<string>();
  let records = 0;
  let rightKind = false;
  let carried = "";
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    const text = carried + (value ?? "");
    // Hold back the end of each piece, in case a tag is split across two.
    const settled = done ? text.length : Math.max(0, text.length - OVERLAP);
    rightKind ||= /<mcq-test-results[\s>/]/.test(text);
    for (const match of text.matchAll(/<mcq-test-result[\s>]|<test-id>\s*([^<]{1,200}?)\s*<\/test-id>/g)) {
      if (match.index >= settled) break;
      if (match[1]) testIds.add(match[1]);
      else records += 1;
    }
    carried = text.slice(settled);
    if (done) break;
  }
  return {
    records,
    testIds: [...testIds],
    warning: !rightKind
      ? "This doesn't look like an exam results file. You can still send it, but it will probably be rejected."
      : records === 0
        ? "We couldn't find any results in this file. You can still send it, but it will probably be rejected."
        : null,
  };
}

/** The line where the API stopped reading, split around the exact character. */
export interface Problem {
  line: number;
  before: string;
  at: string;
  after: string;
}

/** Finds the place a rejection such as "Invalid XML format (line 6, column 46)" points to, if it names one. */
export async function findProblem(file: File, message: string): Promise<Problem | null> {
  const [, line, column] = (/\(line (\d+), column (\d+)\)$/.exec(message) ?? []).map(Number);
  if (!line || !column) return null;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    // The API ignores blank space at the start too, so the line numbers match.
    const characters = [...(text.trimStart().split(/\r\n|\r|\n/)[line - 1] ?? "")];
    const at = characters[column - 1];
    if (!at) return null;
    // A whole file can be on one line, so only show what's nearby.
    const before = characters.slice(Math.max(0, column - 81), column - 1).join("").trimStart();
    return { line, before, at, after: characters.slice(column, column + 40).join("") };
  } catch {
    return null; // The message still says where to look.
  }
}
