import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { generateAnalyticalSummary } from "../services/analytics.service";

const [sep, oct, nov] = sampleRecords;

describe("data gap detection", () => {
  it("distinguishes missing inputs from unavailable ratios", () => {
    const { dataGaps } = generateAnalyticalSummary([
      sep, { ...oct, teachers: 0, enrolled: 0, assessed: 0, sessions_planned: null }, nov,
    ]);
    const gaps = new Map(dataGaps.map((gap) => [gap.id, gap]));
    expect(gaps.get("gap_missing_sessions_planned")?.category).toBe("missing_data");
    expect(gaps.has("gap_missing_teachers")).toBe(false);
    for (const id of ["metric_teacher_ratio", "metric_assessment_coverage", "metric_session_completion"]) {
      expect(gaps.get("gap_calculation_" + id)).toMatchObject({
        category: "unavailable_calculation", relatedMetricIds: [id],
        description: expect.stringContaining("2026-10"),
      });
    }
  });

  it("limits insufficient trend evidence to affected metrics", () => {
    const { dataGaps } = generateAnalyticalSummary([sep, { ...oct, attendance: null }, nov]);
    expect(dataGaps.find((gap) => gap.id === "gap_insufficient_history")?.relatedMetricIds)
      .toEqual(["metric_attendance"]);
  });

  it("distinguishes missing expenditure from zero and a zero baseline", () => {
    const { dataGaps } = generateAnalyticalSummary([
      { ...sep, expenditure: 0 }, { ...oct, expenditure: null }, nov,
    ]);
    expect(dataGaps.find((gap) => gap.id === "gap_change_metric_expenditure")?.description).toContain("zero");
    expect(dataGaps.find((gap) => gap.id === "gap_missing_expenditure")?.description)
      .toBe("Expenditure was not reported for 2026-10.");
    expect(dataGaps.some((gap) => gap.id === "gap_total_expenditure")).toBe(true);
  });

  it("does not claim incomplete coverage when coverage is unknown or complete", () => {
    const { dataGaps } = generateAnalyticalSummary([
      { ...sep, assessed: null }, { ...oct, assessed: oct.enrolled }, { ...nov, assessed: nov.enrolled },
    ]);
    expect(dataGaps.some((gap) => gap.id === "gap_assessment_coverage")).toBe(false);
    expect(dataGaps.some((gap) => gap.id === "gap_missing_assessed")).toBe(true);
  });

  it("reports each calendar gap once even when all uploaded values are present", () => {
    const { dataGaps } = generateAnalyticalSummary([sep, nov, { ...nov, month: "2027-02" }]);
    expect(dataGaps.filter((gap) => gap.category === "missing_data").map((gap) => gap.id))
      .toEqual(["gap_period_2026-09_2026-11", "gap_period_2026-11_2027-02"]);
  });
});
