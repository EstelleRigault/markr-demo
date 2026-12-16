/**
 * Demo mode: pretends to be a room full of grading machines. Everything goes
 * through the real /import, so the dashboards behave exactly as they would live.
 * Only runs with `docker compose --profile demo up`.
 */
import { setTimeout as sleep } from "node:timers/promises";

const target = process.env.IMPORT_URL || "http://localhost:4567/import";
const PAUSE_MS = 2500;
// Each run invents new students, so restarting the demo doesn't look like a wave of rescans.
const run = String(Math.floor(Date.now() / 1000) % 1_000_000).padStart(6, "0");

interface Exam {
  id: string;
  marks: number;
  ability: number; // typical share of marks, 0 to 1
  spread: number;
  weight: number; // how often its papers come through
  target: number; // stop after this many students
  students: number;
}

// A whole exam season. Fixed sums give each test its own difficulty and size, the same on every run.
const exams: Exam[] = Array.from({ length: 48 }, (_, i) => {
  const vary = (step: number) => (i * step) % 1; // spreads tests evenly between 0 and 1
  const weight = i === 0 ? 6 : 1 + Math.floor(vary(0.382) * 4);
  return {
    id: String(2031 + i),
    marks: [40, 25, 50, 20, 60, 30][i % 6]!,
    ability: 0.4 + 0.42 * ((0.55 + vary(0.618)) % 1),
    spread: 0.11 + 0.12 * vary(0.27),
    weight,
    target: weight * 400,
    students: 0,
  };
});

const first = ["Ada", "Bram", "Cleo", "Dev", "Esi", "Finn", "Gus", "Hana", "Ivo", "June", "Kai", "Lena", "Milo", "Nia"];
const last = ["Abbott", "Banerjee", "Costa", "Dunn", "Egan", "Farah", "Grieve", "Huang", "Iqbal", "Jansen", "Kaur", "Lowe"];
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;
const between = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/** A random number from a bell curve: usually between -2 and 2, and most often near 0. */
function bell(): number {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

function paper(exam: Exam, student: string, obtained: number): string {
  // Now and then the machine's own total is out by one, so there is something to check.
  const tallied = Math.random() < 0.01 && obtained > 0 ? obtained - 1 : obtained;
  const answers = Array.from({ length: exam.marks }, (_, i) =>
    `<answer question="${i}" marks-available="1" marks-awarded="${i < tallied ? 1 : 0}">${pick(["A", "B", "C", "D"])}</answer>`,
  ).join("");
  return `<mcq-test-result scanned-on="${new Date().toISOString()}">` +
    `<first-name>${pick(first)}</first-name><last-name>${pick(last)}</last-name>` +
    `<student-number>${student}</student-number><test-id>${exam.id}</test-id>${answers}` +
    `<summary-marks available="${exam.marks}" obtained="${obtained}" /></mcq-test-result>`;
}

function batch(exam: Exam, size: number): string {
  const papers: string[] = [];
  for (let i = 0; i < size; i += 1) {
    exam.students += 1;
    const student = `${run}${String(exam.students).padStart(4, "0")}`;
    const share = Math.min(1, Math.max(0, exam.ability + bell() * exam.spread));
    const obtained = Math.round(share * exam.marks);
    // A folded paper scores low first, then gets scanned again.
    if (Math.random() < 0.05) papers.push(paper(exam, student, Math.floor(obtained * 0.6)));
    papers.push(paper(exam, student, obtained));
  }
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<mcq-test-results>${papers.join("\n")}</mcq-test-results>`;
}

async function send(document: string): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "text/xml+markr" },
        body: document,
      });
      if (response.ok) return;
      console.error(`demo: ${response.status} ${await response.text()}`);
    } catch {
      console.error("demo: waiting for the API");
    }
    await sleep(Math.min(attempt * 1000, 10000));
  }
}

process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));

console.log("demo: sending made-up results");
for (const exam of exams) await send(batch(exam, between(40, 120)));

for (;;) {
  const open = exams.filter((exam) => exam.students < exam.target);
  if (open.length === 0) break;
  await sleep(PAUSE_MS * (0.5 + Math.random()));
  // Sometimes two machines deliver at once.
  const weighted = open.flatMap((exam) => Array<Exam>(exam.weight).fill(exam));
  const chosen = new Set(Array.from({ length: between(1, 2) }, () => pick(weighted)));
  await Promise.all([...chosen].map((exam) => send(batch(exam, between(4, 18)))));
}
console.log("demo: all papers are in");
