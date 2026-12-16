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
