import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleProgramme } from "@/data/sample-programme";
import { buildEvidenceLookup } from "@/features/analytics/evidence";
import type { AnalysisResponse } from "@/features/analytics/schemas/analysis.schema";
import type { ValidationResult } from "@/features/data-processing/types/validation.types";
import { POST as analyze } from "./analyze/route";
import { POST as validate } from "./validate/route";

const base = "http://localhost/api/programme";
const template = readFileSync("public/templates/programme-template.csv", "utf8");
const [header, sep, , nov] = template.trimEnd().split(/\r?\n/);

async function analyzeCsv(csv: string) {
  const form = new FormData();
  form.append("file", new File([csv], "programme.csv", { type: "text/csv" }));
  const upload = await validate(new Request(base + "/validate", { method: "POST", body: form }));
  expect(upload.status).toBe(200);
  const validation: ValidationResult = await upload.json();
  expect(validation.success).toBe(true);

  const response = await analyze(new Request(base + "/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ programme: sampleProgramme, records: validation.records }),
  }));
  expect(response.status).toBe(200);
  const result: AnalysisResponse = await response.json();
  if (!result.success) throw new Error(JSON.stringify(result.errors));
  expect(result.programme).toEqual(sampleProgramme);
  return result.summary;
}

describe("CSV upload through programme analysis", () => {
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

  it("keeps blanks distinct from zero and flags gaps after sorting", async () => {
    const summary = await analyzeCsv([
      header, nov.replace(",72,", ",,"), sep.replace(",82,", ",0,"),
    ].join("\n"));
    expect(summary.totalExpenditure).toBeNull();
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
    expect(summary.metrics.every((m) => m.change === null)).toBe(true);
    expect(summary.metrics.find((m) => m.id === "metric_teacher_ratio")?.current).toBeNull();
  });
});
