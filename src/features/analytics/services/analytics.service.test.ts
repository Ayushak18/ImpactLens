import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { validateProgrammeFile } from "@/features/data-processing/services/validation.service";
import { generateAnalyticalSummary } from "./analytics.service";

const [sep, oct, nov] = sampleRecords;
const csv = readFileSync("public/templates/programme-template.csv", "utf8");

describe("generateAnalyticalSummary", () => {
  it("turns the downloadable template into serialisable, traceable facts", async () => {
    const validation = await validateProgrammeFile(new File([csv], "sample.csv"));
    expect(validation.success).toBe(true);
    const summary = generateAnalyticalSummary(validation.records, validation.warnings);
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
    expect(summary).toMatchObject({
      period: { start: "2026-09", end: "2026-11" },
      recordCount: 3,
      totalExpenditure: 260000,
      warnings: [],
    });
    expect(summary.metrics.map((m) => [m.id, m.trend])).toEqual([
      ["metric_enrolment", "increasing"],
      ["metric_attendance", "decreasing"],
      ["metric_reading_score", "increasing"],
      ["metric_teachers", "stable"],
      ["metric_teacher_ratio", "increasing"],
      ["metric_assessment_coverage", "decreasing"],
      ["metric_session_completion", "fluctuating"],
      ["metric_expenditure", "increasing"],
    ]);
    expect(summary.metrics.find((m) => m.id === "metric_attendance")).toMatchObject({
      initial: 82, current: 72, change: -10, changeUnit: "percentage_points",
    });
    expect(summary.alerts).toHaveLength(3);
    expect(summary.dataGaps.map((gap) => gap.id)).toEqual([
      "gap_assessment_coverage", "gap_individual_progress", "gap_centre_performance", "gap_causation",
    ]);
  });

  it("preserves validation warnings and keeps comparisons distinct from trends", async () => {
    const [header, first, , last] = csv.trimEnd().split(/\r?\n/);
    const file = new File([[header, last, first.replace(",82,", ",,")].join("\n")], "gap.csv");
    const validation = await validateProgrammeFile(file);
    expect(validation.warnings.map((w) => w.code)).toEqual(["MISSING_ATTENDANCE", "MISSING_REPORTING_PERIOD"]);
    const summary = generateAnalyticalSummary(validation.records, validation.warnings);
    expect(summary.warnings).toEqual(validation.warnings);
    expect(summary.totalExpenditure).toBeNull();
    expect(summary.metrics[0]).toMatchObject({ change: 30, trend: "insufficient_data" });
    expect(summary.dataGaps.map((gap) => gap.id)).toEqual(expect.arrayContaining([
      "gap_period_2026-09_2026-11", "gap_total_expenditure", "gap_missing_attendance",
    ]));
    expect(summary.alerts.some((alert) => alert.id === "alert_declining_attendance")).toBe(false);
  });

  it("returns only current facts for single-month comparisons", () => {
    const summary = generateAnalyticalSummary([nov]);
    expect(summary.metrics.every((m) => m.change === null && m.trend === "insufficient_data")).toBe(true);
    expect(summary.dataGaps.some((gap) => gap.id === "gap_insufficient_history")).toBe(true);
    expect(summary.totalExpenditure).toBe(95000);
  });

  it("is deterministic on frozen input and supports threshold overrides", () => {
    const rows = Object.freeze(sampleRecords.map((record) => Object.freeze({ ...record })));
    const summary = generateAnalyticalSummary(rows);
    expect(generateAnalyticalSummary(rows)).toEqual(summary);
    expect(generateAnalyticalSummary(rows, [], { minimumSessionCompletion: 95 }).alerts)
      .toHaveLength(summary.alerts.length + 1);
  });

  it("requires non-empty, unique and ordered input", () => {
    expect(() => generateAnalyticalSummary([])).toThrow(RangeError);
    expect(() => generateAnalyticalSummary([oct, sep])).toThrow(RangeError);
    expect(() => generateAnalyticalSummary([nov, nov])).toThrow(RangeError);
  });
});
