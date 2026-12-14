import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { buildEvidenceLookup } from "@/features/analytics/evidence";
import type { AnalysisResponse } from "@/features/analytics/schemas/analysis.schema";
import type { ValidationResult } from "@/features/data-processing/types/validation.types";
import { POST as analyze } from "./analyze/route";
import { POST as validate } from "./validate/route";

const base = "http://localhost/api/programme";
const template = readFileSync("public/templates/programme-template.csv", "utf8");
const [header, sep, oct, nov] = template.trimEnd().split(/\r?\n/);

function withValue(row: string, field: string, value: number | null) {
  const cells = row.split(",");
  const index = header.split(",").indexOf(field);
  if (index < 0) throw new Error("Unknown template column: " + field);
  cells[index] = value === null ? "" : String(value);
  return cells.join(",");
}

function uploadCsv(csv: string) {
  const form = new FormData();
  form.append("file", new File([csv], "programme.csv", { type: "text/csv" }));
  return validate(new Request(base + "/validate", { method: "POST", body: form }));
}

function analyzeRecords(records: ValidationResult["records"]) {
  return analyze(new Request(base + "/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ programme: sampleProgramme, records }),
  }));
}

async function analyzeCsv(csv: string) {
  const upload = await uploadCsv(csv);
  expect(upload.status).toBe(200);
  const validation: ValidationResult = await upload.json();
  expect(validation.success).toBe(true);

  const response = await analyzeRecords(validation.records);
  expect(response.status).toBe(200);
  const result: AnalysisResponse = await response.json();
  if (!result.success) throw new Error(JSON.stringify(result.errors));
  expect(result.programme).toEqual(sampleProgramme);
  return result.summary;
}

describe("CSV upload through programme analysis", () => {
  it.each([
    ["enrolled", -1, "INVALID_ENROLLED"],
    ["attendance", 100.1, "INVALID_ATTENDANCE"],
    ["attendance", -0.1, "INVALID_ATTENDANCE"],
    ["reading_score", 101, "INVALID_READING_SCORE"],
    ["reading_score", -1, "INVALID_READING_SCORE"],
    ["expenditure", -0.01, "INVALID_EXPENDITURE"],
    ["teachers", 2.5, "INVALID_TEACHERS"],
    ["assessed", 261, "ASSESSED_EXCEEDS_ENROLMENT"],
  ] as const)("blocks %s = %s at both API boundaries", async (field, value, code) => {
    const upload = await uploadCsv([header, sep, oct, withValue(nov, field, value)].join("\n"));
    expect(upload.status).toBe(422);
    expect(await upload.json()).toMatchObject({
      success: false, records: [],
      errors: [{ severity: "error", code, field, row: 4, month: "2026-11" }],
    });

    const records = sampleRecords.map(row => row.month === "2026-11" ? { ...row, [field]: value } : row);
    const response = await analyzeRecords(records);
    expect(response.status).toBe(422);
    const result = await response.json();
    expect(result.success).toBe(false);
    // A negative enrolment can also trigger the assessed-versus-enrolled rule.
    expect(result.errors).toContainEqual(expect.objectContaining({
      severity: "error", code: "INVALID_INPUT", field: "records.2." + field,
    }));
    expect(result).not.toHaveProperty("summary");
  });

  it.each([
    ["reading_score", null, "MISSING_READING_SCORE", "metric_reading_score", null],
    ["sessions_conducted", 99, "EXTRA_SESSIONS", "metric_session_completion", 110],
  ] as const)("keeps %s = %s with a warning through analysis", async (field, value, code, id, expected) => {
    const upload = await uploadCsv([header, sep, oct, withValue(nov, field, value)].join("\n"));
    expect(upload.status).toBe(200);
    const validation: ValidationResult = await upload.json();
    const warning = { severity: "warning", code, field, month: "2026-11" };
    expect(validation).toMatchObject({ success: true, errors: [], warnings: [{ ...warning, row: 4 }] });
    expect(validation.records[2][field]).toBe(value);
    const response = await analyzeRecords(validation.records);
    expect(response.status).toBe(200);
    const result: AnalysisResponse = await response.json();
    if (!result.success) throw new Error(JSON.stringify(result.errors));
    expect(result.summary.warnings).toMatchObject([{ ...warning, row: 3 }]);
    const metric = result.summary.metrics.find(item => item.id === id);
    if (expected === null) expect(metric?.current).toBeNull();
    else expect(metric?.current).toBeCloseTo(expected);
  });

  it("delivers Project Udaan results and resolvable evidence over both JSON responses", async () => {
    const summary = await analyzeCsv(template);
    expect(summary).toMatchObject({
      period: { start: "2026-09", end: "2026-11" },
      recordCount: 3, totalExpenditure: 260000, warnings: [],
    });
    const lookup = buildEvidenceLookup(summary);
    expect(summary.metrics).toHaveLength(8);
    expect(summary.alerts).toHaveLength(3);
    expect(summary.dataGaps).toHaveLength(4);
    expect(lookup.size).toBe(15);
    for (const metric of summary.metrics) {
      expect(metric.history.map((point) => point.month)).toEqual(["2026-09", "2026-10", "2026-11"]);
    }
    expect(lookup.get("metric_enrolment")?.data).toMatchObject({ current: 260, change: 30 });
    expect(lookup.get("metric_attendance")?.data).toMatchObject({
      current: 72, change: -10, changeUnit: "percentage_points",
    });
    expect(lookup.get("metric_reading_score")?.data).toMatchObject({ current: 48, change: 2 });
    expect(lookup.get("metric_teachers")?.data).toMatchObject({ current: 10 });
    expect(lookup.get("metric_teacher_ratio")?.data).toMatchObject({ current: 26, change: 30 });
    expect(lookup.get("metric_assessment_coverage")?.data).toMatchObject({ current: 75, change: -15 });
    expect(lookup.get("metric_session_completion")?.data).toMatchObject({
      current: expect.closeTo(93.3333333333, 8), trend: "fluctuating",
    });
    expect(lookup.get("metric_expenditure")?.data).toMatchObject({ current: 95000, change: 18.75 });
  });

  it("keeps zero spending in the total but withholds relative change from zero", async () => {
    const summary = await analyzeCsv([header, withValue(sep, "expenditure", 0), oct, nov].join("\n"));
    expect(summary.totalExpenditure).toBe(180000);
    expect(summary.metrics.find(m => m.id === "metric_expenditure")).toMatchObject({
      initial: 0, current: 95000, change: null, trend: "increasing",
    });
    expect(summary.dataGaps.map(gap => gap.id)).toContain("gap_change_metric_expenditure");
  });

  it("preserves endpoint change but withholds the total and trend for a missing expense", async () => {
    const summary = await analyzeCsv([header, sep, withValue(oct, "expenditure", null), nov].join("\n"));
    expect(summary.totalExpenditure).toBeNull();
    expect(summary.metrics.find(m => m.id === "metric_expenditure")).toMatchObject({
      change: 18.75, trend: "insufficient_data",
      history: [{ value: 80000 }, { month: "2026-10", value: null }, { value: 95000 }],
    });
    expect(summary.dataGaps.map(gap => gap.id)).toEqual(expect.arrayContaining([
      "gap_missing_expenditure", "gap_total_expenditure",
    ]));
  });

  it("classifies a reversal after sorting even when the endpoints match", async () => {
    const summary = await analyzeCsv([header, withValue(nov, "attendance", 82), sep, oct].join("\n"));
    expect(summary.metrics.find(m => m.id === "metric_attendance")).toMatchObject({
      change: 0, trend: "fluctuating",
      history: [
        { month: "2026-09", value: 82 },
        { month: "2026-10", value: 78 },
        { month: "2026-11", value: 82 },
      ],
    });
  });

  it("withholds a ratio when the numerator is missing while retaining unrelated results", async () => {
    const summary = await analyzeCsv([header, sep, oct, withValue(nov, "assessed", null)].join("\n"));
    expect(summary.metrics.find(m => m.id === "metric_assessment_coverage")).toMatchObject({
      initial: 90, current: null, change: null, trend: "insufficient_data",
    });
    expect(summary.dataGaps.map(gap => gap.id)).toContain("gap_calculation_metric_assessment_coverage");
    expect(summary.metrics.find(m => m.id === "metric_teacher_ratio")?.current).toBe(26);
  });

  it("keeps blanks distinct from zero and flags gaps after sorting", async () => {
    const summary = await analyzeCsv([
      header, nov.replace(",72,", ",,"), sep.replace(",82,", ",0,"),
    ].join("\n"));
    expect(summary.totalExpenditure).toBeNull();
    expect(summary.dataGaps.map(gap => gap.id)).toContain("gap_period_2026-09_2026-11");
    expect(summary.warnings.map((w) => w.code)).toEqual(["MISSING_ATTENDANCE", "MISSING_REPORTING_PERIOD"]);
    expect(summary.metrics.find((m) => m.id === "metric_attendance")).toMatchObject({
      history: [{ month: "2026-09", value: 0 }, { month: "2026-11", value: null }],
      change: null, trend: "insufficient_data",
    });
  });

  it("retains single-month facts when a ratio cannot be calculated", async () => {
    const summary = await analyzeCsv([header, sep.replace(",10,", ",0,")].join("\n"));
    expect(summary.warnings.map((w) => w.code)).toEqual(["ZERO_TEACHERS", "INSUFFICIENT_HISTORY"]);
    expect(summary.totalExpenditure).toBe(80000);
    expect(summary.metrics.every((m) => m.change === null && m.trend === "insufficient_data")).toBe(true);
    expect(summary.metrics.find((m) => m.id === "metric_teacher_ratio")?.current).toBeNull();
  });
});
