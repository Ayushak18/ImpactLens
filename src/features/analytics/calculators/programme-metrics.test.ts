import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import {
  calculateAssessmentCoverage,
  calculateChildrenPerTeacher,
  calculateProgrammeMetrics,
  calculateSessionCompletionRate,
  calculateTotalExpenditure,
} from "./programme-metrics";

const [sep, oct, nov] = sampleRecords;

describe("Project Udaan programme metrics", () => {
  const metrics = calculateProgrammeMetrics(sampleRecords);

  it.each([
    ["enrolment", 200, 260, 30, "count", "percent"],
    ["attendance", 82, 72, -10, "percent", "percentage_points"],
    ["readingScore", 46, 48, 2, "score", "points"],
    ["teachers", 10, 10, 0, "count", "absolute"],
    ["childrenPerTeacher", 20, 26, 30, "ratio", "percent"],
    ["assessmentCoverage", 90, 75, -15, "percent", "percentage_points"],
    ["expenditure", 80000, 95000, 18.75, "currency", "percent"],
  ] as const)("compares %s with the expected units", (key, initial, current, change, unit, changeUnit) => {
    expect(metrics[key]).toEqual({ initial, current, change, unit, changeUnit });
  });

  it("keeps session completion and its percentage-point change unrounded", () => {
    const rate = metrics.sessionCompletionRate;
    expect(rate).toMatchObject({ unit: "percent", changeUnit: "percentage_points" });
    expect(rate.initial).toBeCloseTo(94.44444444444444, 10);
    expect(rate.current).toBeCloseTo(93.33333333333333, 10);
    expect(rate.change).toBeCloseTo(-1.11111111111111, 10);
  });

  it("totals expenditure across all three months", () => {
    expect(metrics.totalExpenditure).toBe(260000);
  });
});

describe("calculateProgrammeMetrics", () => {
  it("keeps the original endpoints when a baseline or current value is missing", () => {
    const metrics = calculateProgrammeMetrics([
      { ...sep, enrolled: null }, oct, { ...nov, attendance: null },
    ]);
    expect(metrics.enrolment).toMatchObject({ initial: null, current: 260, change: null });
    expect(metrics.childrenPerTeacher).toMatchObject({ initial: null, current: 26, change: null });
    expect(metrics.attendance).toMatchObject({ initial: 82, current: null, change: null });
  });

  it("compares endpoints across a gap without reporting a partial total", () => {
    const metrics = calculateProgrammeMetrics([sep, nov]);
    expect(metrics.enrolment.change).toBe(30);
    expect(metrics.expenditure.change).toBe(18.75);
    expect(metrics.totalExpenditure).toBeNull();
  });

  it("keeps single-month values without implying change", () => {
    const { totalExpenditure, ...metrics } = calculateProgrammeMetrics([nov]);
    expect(totalExpenditure).toBe(95000);
    expect(metrics.enrolment.current).toBe(260);
    for (const metric of Object.values(metrics)) {
      expect(metric.initial).toBe(metric.current);
      expect(metric.change).toBeNull();
    }
  });

  it("returns unavailable values for an empty dataset", () => {
    const { totalExpenditure, ...metrics } = calculateProgrammeMetrics([]);
    expect(totalExpenditure).toBeNull();
    for (const metric of Object.values(metrics)) {
      expect(metric).toMatchObject({ initial: null, current: null, change: null });
    }
  });

  it("distinguishes zero baselines for relative and absolute changes", () => {
    const metrics = calculateProgrammeMetrics([
      { ...sep, enrolled: 0, assessed: 0, attendance: 0, teachers: 0, expenditure: 0 },
      oct,
    ]);
    expect(metrics.enrolment.change).toBeNull();
    expect(metrics.expenditure.change).toBeNull();
    expect(metrics.attendance.change).toBe(78);
    expect(metrics.teachers.change).toBe(10);
    expect(metrics.childrenPerTeacher.change).toBeNull();
    expect(metrics.assessmentCoverage.change).toBeNull();
    expect(metrics.totalExpenditure).toBe(85000);
  });

  it("accepts frozen records without changing their contents", () => {
    const records = Object.freeze(sampleRecords.map((r) => Object.freeze({ ...r })));
    calculateProgrammeMetrics(records);
    expect(records).toEqual(sampleRecords);
  });
});

describe("derived monthly metrics", () => {
  it.each([null, 0])("handles a denominator of %s", (value) => {
    expect(calculateChildrenPerTeacher({ ...nov, teachers: value })).toBeNull();
    expect(calculateAssessmentCoverage({ ...nov, enrolled: value, assessed: 0 })).toBeNull();
    expect(calculateSessionCompletionRate({ ...nov, sessions_planned: value })).toBeNull();
  });

  it("propagates missing numerators", () => {
    expect(calculateChildrenPerTeacher({ ...nov, enrolled: null })).toBeNull();
    expect(calculateAssessmentCoverage({ ...nov, assessed: null })).toBeNull();
    expect(calculateSessionCompletionRate({ ...nov, sessions_conducted: null })).toBeNull();
  });

  it("allows more sessions than planned", () => {
    expect(calculateSessionCompletionRate({ ...nov, sessions_conducted: 99 }))
      .toBeCloseTo(110, 10);
  });
});

describe("calculateTotalExpenditure", () => {
  it("rejects incomplete expenditure even when the endpoints are present", () => {
    expect(calculateTotalExpenditure([sep, { ...oct, expenditure: null }, nov])).toBeNull();
  });

  it("sums decimal amounts across consecutive calendar years", () => {
    expect(calculateTotalExpenditure([
      { ...nov, month: "2026-12", expenditure: 10.25 },
      { ...nov, month: "2027-01", expenditure: 20.5 },
    ])).toBe(30.75);
  });

  it("does not double count repeated months", () => {
    expect(calculateTotalExpenditure([sep, sep])).toBeNull();
  });

  it("returns null if the sum overflows", () => {
    expect(calculateTotalExpenditure([
      { ...sep, expenditure: Number.MAX_VALUE },
      { ...oct, expenditure: Number.MAX_VALUE },
    ])).toBeNull();
  });
});
