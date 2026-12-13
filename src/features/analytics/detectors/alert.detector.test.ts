import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { calculateProgrammeMetrics } from "../calculators/programme-metrics";
import { generateHistoricalTimeSeries } from "../calculators/historical-series";
import { detectAlerts, type AlertThresholds } from "./alert.detector";

const base = { ...sampleRecords[0], sessions_conducted: 81 };
const next = { ...base, month: "2026-10" };
const last = { ...base, month: "2026-11" };

function alerts(records: typeof sampleRecords, limits?: Partial<AlertThresholds>) {
  return detectAlerts(calculateProgrammeMetrics(records), generateHistoricalTimeSeries(records), limits);
}

describe("detectAlerts", () => {
  it("flags only the three evidenced concerns in Project Udaan", () => {
    expect(alerts(sampleRecords).map((a) => a.id)).toEqual([
      "alert_declining_attendance", "alert_declining_coverage", "alert_teaching_capacity",
    ]);
  });

  it("rounds displayed values without hiding tiny declines", () => {
    expect(alerts(sampleRecords)[1].description).toContain("82.61%");
    const result = alerts([base, { ...next, attendance: 81.999 }]);
    expect(result[0].description).toContain("81.999%");
  });

  it.each([NaN, -1, Infinity])("rejects an invalid review threshold %s", (limit) => {
    expect(() => alerts(sampleRecords, { attendanceDropPoints: limit })).toThrow(RangeError);
  });

  it("flags small dips despite recovery, citing their months", () => {
    const result = alerts([base, { ...next, attendance: 81.99, assessed: 179 }, last]);
    expect(result).toHaveLength(2);
    for (const alert of result) {
      expect(alert.description).toContain(base.month);
      expect(alert.description).toContain(next.month);
    }
  });

  it("cites actual dates across missing values without inventing a zero", () => {
    const result = alerts([base, { ...next, attendance: null }, { ...last, attendance: 81 }]);
    expect(result).toHaveLength(1);
    expect(result[0].description).toContain(last.month);
    expect(result[0].description).not.toContain(next.month);
  });

  it("does not flag constant values or exactly 90% completion", () => {
    expect(alerts([base, next])).toEqual([]);
  });

  it("flags low completion even in a single reporting month", () => {
    expect(alerts([{ ...base, sessions_conducted: 0 }])).toMatchObject([
      { id: "alert_low_session_completion" },
    ]);
  });

  it.each([64000, 96000])("includes a 20 percent change to %s", (expenditure) => {
    expect(alerts([base, { ...next, expenditure }])).toMatchObject([
      { id: "alert_expenditure_change" },
    ]);
  });

  it("does not flag proportional teacher growth", () => {
    expect(alerts([base, { ...next, enrolled: 220, assessed: 198, teachers: 11 }])).toEqual([]);
  });

  it("avoids alerts from undefined ratios or a zero expenditure baseline", () => {
    expect(alerts([{ ...base, expenditure: 0 }, {
      ...next, enrolled: 250, teachers: 0, sessions_planned: 0, assessed: null, attendance: null,
    }])).toEqual([]);
  });

  it("supports per-analysis overrides without altering defaults", () => {
    const rows = [base, { ...next, attendance: 81, assessed: 179, expenditure: 90000 }];
    expect(alerts(rows, {
      coverageDropPoints: 2, attendanceDropPoints: 2,
      minimumSessionCompletion: 95, expenditureChangePercent: 10,
    }).map((a) => a.id)).toEqual(["alert_low_session_completion", "alert_expenditure_change"]);
    expect(alerts(rows).map((a) => a.id)).toEqual(["alert_declining_attendance", "alert_declining_coverage"]);
  });
});
