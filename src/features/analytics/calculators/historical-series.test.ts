import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { calculateProgrammeMetrics } from "./programme-metrics";
import { generateHistoricalTimeSeries } from "./historical-series";

describe("generateHistoricalTimeSeries", () => {
  const history = generateHistoricalTimeSeries(sampleRecords);
  const metrics = calculateProgrammeMetrics(sampleRecords);

  it.each([
    ["enrolment", [200, 230, 260]],
    ["attendance", [82, 78, 72]],
    ["readingScore", [46, 47, 48]],
    ["teachers", [10, 10, 10]],
    ["childrenPerTeacher", [20, 23, 26]],
    ["assessmentCoverage", [90, 82.608695652174, 75]],
    ["sessionCompletionRate", [94.444444444444, 97.777777777778, 93.333333333333]],
    ["expenditure", [80000, 85000, 95000]],
  ] as const)("matches %s across the full period", (key, expected) => {
    const series = history[key];
    expect(series.map((p) => p.month)).toEqual(["2026-09", "2026-10", "2026-11"]);
    series.forEach((point, i) => expect(point.value).toBeCloseTo(expected[i], 9));
    expect(series[0].value).toBe(metrics[key].initial);
    expect(series.at(-1)?.value).toBe(metrics[key].current);
  });

  it("leaves absent months out and distinguishes zero from null", () => {
    const input = Object.freeze([
      Object.freeze({ ...sampleRecords[0], attendance: 0 }),
      Object.freeze({ ...sampleRecords[2], attendance: null }),
    ]);
    expect(generateHistoricalTimeSeries(input).attendance).toEqual([
      { month: "2026-09", value: 0 }, { month: "2026-11", value: null },
    ]);
  });

  it("keeps unavailable ratios in a single-month series", () => {
    const result = generateHistoricalTimeSeries([
      { ...sampleRecords[0], enrolled: 0, assessed: 0, teachers: 0, sessions_planned: null },
    ]);
    for (const series of [result.assessmentCoverage, result.childrenPerTeacher, result.sessionCompletionRate]) {
      expect(series).toEqual([{ month: "2026-09", value: null }]);
    }
  });

  it("returns eight empty series for empty input", () => {
    const series = Object.values(generateHistoricalTimeSeries([]));
    expect(series).toHaveLength(8);
    series.forEach((values) => expect(values).toEqual([]));
  });
});
