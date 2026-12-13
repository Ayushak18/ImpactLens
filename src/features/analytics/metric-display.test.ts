import { describe, expect, it } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { analyzeProgramme } from "./services/analyze-programme";
import { comparisonLabel, displayValue } from "./metric-display";

describe("KPI comparisons", () => {
  const result = analyzeProgramme({ programme: sampleProgramme, records: sampleRecords });
  if (!result.success) throw new Error("Sample analysis failed");

  it.each([
    ["enrolment", "30%", "Up", "positive"],
    ["attendance", "10 pp", "Down", "negative"],
    ["reading_score", "2 points", "Up", "positive"],
    ["teacher_ratio", "30%", "Up", "attention"],
    ["assessment_coverage", "15 pp", "Down", "negative"],
    ["session_completion", "1.11 pp", "Down", "negative"],
    ["expenditure", "18.75%", "Up", "neutral"],
  ])("formats %s from the analytics engine", (key, text, direction, tone) => {
    const metric = result.summary.metrics.find(item => item.id === "metric_" + key);
    if (!metric) throw new Error(key);
    expect(comparisonLabel(metric, false)).toEqual({ text, direction, tone });
  });

  const base = result.summary.metrics[0];

  it("keeps an unchanged value distinct from a missing comparison", () => {
    expect(comparisonLabel({ ...base, change: 0 }, false).text).toBe("No change");
    expect(comparisonLabel({ ...base, initial: null, change: null }, false).text).toBe("Comparison unavailable");
    expect(comparisonLabel({ ...base, current: null, change: null }, false).text).toBe("Comparison unavailable");
    expect(comparisonLabel({ ...base, initial: 0, change: null }, false).text).toBe("Zero baseline");
    expect(comparisonLabel({ ...base, change: null }, true).text).toBe("One month only");
  });

  it("keeps absolute staffing changes neutral", () => {
    expect(comparisonLabel({ ...base, id: "metric_teachers", changeUnit: "absolute", change: -1 }, false))
      .toEqual({ text: "1", direction: "Down", tone: "neutral" });
  });

  it("distinguishes missing values, zero and formatted units", () => {
    expect(displayValue(null, "percent")).toBe("Unavailable");
    expect(displayValue(0, "percent")).toBe("0%");
    expect(displayValue(95000, "currency")).toBe("₹95,000");
    expect(displayValue(93.33333, "percent")).toBe("93.33%");
  });
});
