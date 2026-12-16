import type { Highlight } from "@/components/histogram";
import { SMALL_GROUP, percent, plural, round, whole } from "./format";
import type { Aggregate, LiveTest } from "./types";

export type StatKey = keyof Aggregate;

interface Stat {
  label: string;
  /** The short name from the data, shown small beside the label. Only read aloud when it adds something, like p25. */
  code?: string;
  show: (value: number) => string;
}

export const stats: Record<StatKey, Stat> = {
  mean: { label: "Mean", show: percent },
  count: { label: "Count", show: (value) => whole(Math.round(value)) },
  min: { label: "Minimum", code: "min", show: percent },
  p25: { label: "Lower quartile", code: "p25", show: percent },
  p50: { label: "Median", code: "p50", show: percent },
  p75: { label: "Upper quartile", code: "p75", show: percent },
  max: { label: "Maximum", code: "max", show: percent },
  stddev: { label: "Standard deviation", code: "stddev", show: percent },
};

interface Explanation {
  key: StatKey;
  title: string;
  sentence: string;
  highlight: Highlight;
}

/** One row of a board as a sentence, for screen readers. The same facts are drawn as separate columns. */
export function spokenScores({ mean, count, p25, p75 }: Aggregate): string {
  return `Average ${percent(mean)}, ${plural(count, "student")}. The middle half scored ${percent(p25)} to ${percent(p75)}.`;
}

/** The range of scores with the most students in it. */
export function busiestRange({ histogram }: LiveTest) {
  return histogram.bins.reduce((best, bin) => (bin.count > best.count ? bin : best));
}

/** What someone glancing at the page would take in, for people who are listening to it. */
export function spokenSummary(test: LiveTest): string {
  const { aggregate: a } = test;
  const opening = `${plural(a.count, "student")} so far, with an average of ${percent(a.mean)}.`;
  if (a.count < SMALL_GROUP) return opening;
  const busiest = busiestRange(test);
  return `${opening} The middle half scored ${percent(a.p25)} to ${percent(a.p75)}. ` +
    `The most common range is ${busiest.lower_pct}% to ${busiest.upper_pct}%, with ${plural(busiest.count, "student")}.`;
}

/** One standard deviation either side of the average, kept on the scale. */
export function typicalSpread({ mean, stddev }: Aggregate) {
  return { low: Math.max(0, mean - stddev), high: Math.min(100, mean + stddev) };
}

/** Says what each number means, using this test's own results. */
export function explain(a: Aggregate): Explanation[] {
  const { low, high } = typicalSpread(a);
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
      sentence: a.p25 === 0 ? "At least a quarter of students scored 0%." : `A quarter of students scored ${percent(a.p25)} or less.`,
      highlight: { from: 0, to: a.p25, label: "Lowest quarter" },
    },
    {
      key: "p75",
      title: "Three quarters of the way up",
      sentence:
        (a.p75 === 100 ? "At least a quarter of students got everything right." : `A quarter of students scored ${percent(a.p75)} or more.`) +
        ` The middle half sit between ${percent(a.p25)} and ${percent(a.p75)}.`,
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
      sentence: a.min === 0 ? "The lowest score so far is 0%, so at least one student got no marks." : `Nobody has scored below ${percent(a.min)} so far.`,
      highlight: { from: 0, to: a.min, label: a.min === 0 ? "Lowest score 0%" : "No scores here yet" },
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
