import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import type { ValidationWarning } from "../../data-processing/types/validation.types";
import { generateHistoricalTimeSeries } from "../calculators/historical-series";
import { calculateProgrammeMetrics } from "../calculators/programme-metrics";
import { detectAlerts, type AlertThresholds } from "../detectors/alert.detector";
import { detectDataGaps } from "../detectors/data-gap.detector";
import { detectTrend } from "../detectors/trend.detector";
import { buildEvidenceLookup, metricDefinitions, metricKeys } from "../evidence";
import type { AnalyticalSummary, Metric } from "../types/analytics.types";

/** Pass the records and warnings from a successful validation result. */
export function generateAnalyticalSummary(
  records: readonly ProgrammeRecord[],
  warnings: readonly ValidationWarning[] = [],
  thresholds: Partial<AlertThresholds> = {},
): AnalyticalSummary {
  if (!records.length) throw new RangeError("Analysis requires at least one record.");
  if (records.some((r, i) => i > 0 && r.month <= records[i - 1].month)) {
    throw new RangeError("Analysis requires unique months in chronological order.");
  }

  const comparisons = calculateProgrammeMetrics(records);
  const history = generateHistoricalTimeSeries(records);
  const metrics: Metric[] = metricKeys.map((key) => ({
    ...metricDefinitions[key],
    ...comparisons[key],
    history: history[key],
    trend: detectTrend(history[key]),
  }));

  const summary: AnalyticalSummary = {
    period: { start: records[0].month, end: records[records.length - 1].month },
    recordCount: records.length,
    totalExpenditure: comparisons.totalExpenditure,
    metrics,
    alerts: detectAlerts(comparisons, history, thresholds),
    dataGaps: detectDataGaps(records, metrics, comparisons.totalExpenditure),
    warnings: [...warnings],
  };
  // Verify evidence links before returning a JSON-compatible summary.
  buildEvidenceLookup(summary);
  return summary;
}
