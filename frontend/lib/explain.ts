import type { Highlight } from "@/components/histogram";
import { percent, plural, round } from "./format";
import type { Aggregate } from "./types";

export type StatKey = keyof Aggregate;

interface Stat {
  key: StatKey;
  label: string;
  /** The short name from the data, shown small beside the label. */
  code?: string;
  show: (value: number) => string;
}

export const stats: Record<StatKey, Stat> = {
  mean: { key: "mean", label: "Mean", show: percent },
  count: { key: "count", label: "Count", show: (value) => Math.round(value).toLocaleString("en-AU") },
  min: { key: "min", label: "Minimum", code: "min", show: percent },
  p25: { key: "p25", label: "Lower quartile", code: "p25", show: percent },
  p50: { key: "p50", label: "Median", code: "p50", show: percent },
  p75: { key: "p75", label: "Upper quartile", code: "p75", show: percent },
  max: { key: "max", label: "Maximum", code: "max", show: percent },
  stddev: { key: "stddev", label: "Standard deviation", code: "stddev", show: percent },
};

interface Explanation {
  key: StatKey;
  title: string;
  sentence: string;
  highlight: Highlight;
}

/** Says what each number means, using this test's own results. */
export function explain(a: Aggregate): Explanation[] {
  const low = Math.max(0, a.mean - a.stddev);
  const high = Math.min(100, a.mean + a.stddev);
  const skew = a.mean - a.p50;
  return [
    {
      key: "mean",
      title: "The average score",
      sentence: `Add up every score, share it out equally, and each student gets ${percent(a.mean)}.`,
      highlight: { from: 0, to: a.mean, label: `Average ${percent(a.mean)}` },
    },
    {
      key: "p50",
      title: "The student in the middle",
      sentence:
        `Line everyone up by score and the one in the middle has ${percent(a.p50)}. ` +
        (Math.abs(skew) < 1
          ? "That's close to the average, so neither end is pulling it far."
          : `The average is ${round(Math.abs(skew))} points ${skew > 0 ? "higher, pulled up by some strong scores" : "lower, pulled down by some weak scores"}.`),
      highlight: { from: 0, to: a.p50, label: "Lower half of students" },
    },
    {
      key: "p25",
      title: "A quarter of the way up",
      sentence: `A quarter of students scored ${percent(a.p25)} or less.`,
      highlight: { from: 0, to: a.p25, label: "Lowest quarter" },
    },
    {
      key: "p75",
      title: "Three quarters of the way up",
      sentence: `A quarter of students scored ${percent(a.p75)} or more. The middle half sit between ${percent(a.p25)} and ${percent(a.p75)}.`,
      highlight: { from: a.p75, to: 100, label: "Highest quarter" },
    },
    {
      key: "stddev",
      title: "How spread out scores are",
      sentence:
        a.stddev === 0
          ? "Every score is the same, so there's no spread at all."
          : `Scores typically sit about ${round(a.stddev)} points either side of the average. A smaller number means students performed more alike.`,
      highlight: { from: low, to: high, label: `Typical spread ${percent(low)} to ${percent(high)}` },
    },
    {
      key: "min",
      title: "The lowest score",
      sentence: `Nobody has scored below ${percent(a.min)} so far.`,
      highlight: { from: 0, to: a.min, label: "No scores here yet" },
    },
    {
      key: "max",
      title: "The highest score",
      sentence: a.max === 100 ? "At least one student got everything right." : `The top score so far is ${percent(a.max)}.`,
      highlight: { from: a.max, to: 100, label: a.max === 100 ? "Full marks" : "No scores here yet" },
    },
    {
      key: "count",
      title: "Students so far",
      sentence: `These numbers cover ${plural(a.count, "student")}. They can move a lot early on, then settle as more results arrive.`,
      highlight: { from: 0, to: 100, label: "Everyone so far" },
    },
  ];
}
