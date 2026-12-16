// Matches test results to the requirement IDs in SPEC.md and writes docs/requirements.md.
// Fails if any requirement has neither a passing test nor a note saying how it was checked.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const spec = read("SPEC.md");
const manual = JSON.parse(read("tests/manual.json"));
const results = JSON.parse(read("tests/test-results/results.json"));

const tests = new Map();
(function collect(suites) {
  for (const suite of suites ?? []) {
    for (const { title, ok, tests: runs } of suite.specs ?? []) {
      if (runs.every((run) => run.status === "skipped")) continue;
      for (const [, id] of title.matchAll(/\[([A-Z]+-\d+)\]/g)) {
        tests.set(id, [...(tests.get(id) ?? []), { name: title.replace(/\[[A-Z]+-\d+\]\s*/g, ""), ok }]);
      }
    }
    collect(suite.suites);
  }
})(results.suites);

const lines = [];
const count = { tested: 0, manual: 0, todo: 0, failing: 0, missing: 0 };
const problems = [];
for (const line of spec.split("\n")) {
  const heading = /^### (2\..*)/.exec(line)?.[1];
  if (heading) lines.push("", `## ${heading}`, "", "| ID | Requirement | Result | How it was checked |", "|---|---|---|---|");
  const [, id, text] = /^- \[.\] \*\*([A-Z]+-\d+)\*\* (.*)/.exec(line) ?? [];
  if (!id) continue;
  const found = tests.get(id);
  const note = manual[id];
  let state;
  if (found) state = found.every((t) => t.ok) ? "tested" : "failing";
  else state = !note ? "missing" : note.startsWith("TO DO") ? "todo" : "manual";
  count[state] += 1;
  if (state === "failing" || state === "missing") problems.push(`${id}: ${state}`);
  const label = { tested: "Passed", manual: "Checked by hand", todo: "To do", failing: "**Failing**", missing: "**Not covered**" }[state];
  const how = [...(found ?? []).map((t) => `Test: ${t.name}`), note].filter(Boolean).join("<br>");
  lines.push(`| ${id} | ${text.replaceAll("|", "\\|")} | ${label} | ${how.replaceAll("|", "\\|")} |`);
}
const unknown = [...tests.keys()].filter((id) => !spec.includes(`**${id}**`));
if (unknown.length) problems.push(`Tests mention IDs that aren't in the spec: ${unknown.join(", ")}`);

const total = Object.values(count).reduce((a, b) => a + b);
const summary = `${total} requirements: ${count.tested} passed by automated tests, ${count.manual} checked by hand, ${count.todo} to do, ${count.failing} failing, ${count.missing} not covered.`;
writeFileSync(new URL("docs/requirements.md", root), `# Requirements report\n\nWritten by \`./verify.sh\`. Don't edit it by hand.\n\n${summary}\n${lines.join("\n")}\n`);

// Tick the spec to match, so the two never disagree.
writeFileSync(new URL("SPEC.md", root), spec.replace(/^- \[.\] \*\*([A-Z]+-\d+)\*\*/gm, (_, id) => {
  const done = tests.get(id)?.every((t) => t.ok) ?? (manual[id] && !manual[id].startsWith("TO DO"));
  return `- [${done ? "x" : " "}] **${id}**`;
}));

console.log(`\n${summary}`);
for (const problem of problems) console.log(`  ${problem}`);
process.exit(problems.length ? 1 : 0);
