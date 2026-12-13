import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/programme/analyze/route";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { requestAnalysis } from "./request-analysis";

const signal = new AbortController().signal;

afterEach(() => {
  vi.unstubAllGlobals();
});

function useAnalysisRoute() {
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    expect(url).toBe("/api/programme/analyze");
    expect(init.signal).toBe(signal);
    expect(Object.keys(JSON.parse(String(init.body)))).toEqual(["programme", "records"]);
    return POST(new Request(new URL(url, "http://localhost"), init));
  });
}

it("requests the latest monthly metrics through the analysis route", async () => {
  useAnalysisRoute();
  const summary = await requestAnalysis(sampleProgramme, sampleRecords, signal);
  expect(summary.metrics).toHaveLength(8);
  expect(summary.alerts).toHaveLength(3);
  expect(summary.dataGaps).toHaveLength(4);
  expect(summary.metrics.find(metric => metric.id === "metric_enrolment")?.history)
    .toEqual(sampleRecords.map(({ month, enrolled }) => ({ month, value: enrolled })));
  expect(summary.period).toEqual({ start: "2026-09", end: "2026-11" });
  expect(summary.metrics.find(metric => metric.id === "metric_enrolment")?.current).toBe(260);
});

it("distinguishes missing attendance from zero attendance", async () => {
  useAnalysisRoute();
  for (const attendance of [null, 0]) {
    const records = [{ ...sampleRecords[0], attendance }];
    const summary = await requestAnalysis(sampleProgramme, records, signal);
    expect(summary.metrics.find(metric => metric.id === "metric_attendance")?.current).toBe(attendance);
  }
});

it("reports rejected data without treating it as a network error", async () => {
  useAnalysisRoute();
  await expect(requestAnalysis(sampleProgramme, [], signal)).rejects.toThrow("Check your programme");
});

it("rejects incomplete results", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ success: true }));
  await expect(requestAnalysis(sampleProgramme, sampleRecords, signal)).rejects.toThrow("Incomplete");
});

it("handles server failures without requiring JSON", async () => {
  vi.stubGlobal("fetch", async () => new Response("Failed", { status: 503 }));
  await expect(requestAnalysis(sampleProgramme, sampleRecords, signal)).rejects.toThrow("unavailable");
});

it("preserves missing months and affected metrics for the dashboard", async () => {
  useAnalysisRoute();
  const summary = await requestAnalysis(sampleProgramme, [
    { ...sampleRecords[2], attendance: null, teachers: 0 },
    sampleRecords[0],
  ], signal);
  expect(summary.dataGaps).toEqual(expect.arrayContaining([
    expect.objectContaining({
      category: "missing_data",
      description: expect.stringContaining("2026-10"),
    }),
    expect.objectContaining({
      id: "gap_missing_attendance",
      relatedMetricIds: ["metric_attendance"],
    }),
    expect.objectContaining({
      category: "unavailable_calculation",
      description: expect.stringContaining("teacher count above zero"),
    }),
    expect.objectContaining({
      id: "gap_assessment_coverage",
      category: "limited_evidence",
      relatedMetricIds: ["metric_assessment_coverage", "metric_reading_score"],
    }),
    expect.objectContaining({ category: "model_limitation" }),
  ]));
});

it("names only the missing months when a gap crosses calendar years", async () => {
  useAnalysisRoute();
  const summary = await requestAnalysis(sampleProgramme, [
    sampleRecords[2], { ...sampleRecords[2], month: "2027-02" },
  ], signal);
  const gap = summary.dataGaps.find(item => item.id.startsWith("gap_period_"));
  expect(gap?.description).toContain("2026-12 through 2027-01 (2 months)");
});
