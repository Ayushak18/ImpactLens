import type { FieldObservation } from "../programme/schemas/field-observation.schema";
import type { AnalyticalSummary, Evidence, HistoricalMetricKey } from "./types/analytics.types";

export const metricDefinitions = {
  enrolment: { id: "metric_enrolment", name: "Enrolment" },
  attendance: { id: "metric_attendance", name: "Attendance" },
  readingScore: { id: "metric_reading_score", name: "Reading score" },
  teachers: { id: "metric_teachers", name: "Active teachers" },
  childrenPerTeacher: { id: "metric_teacher_ratio", name: "Children per teacher" },
  assessmentCoverage: { id: "metric_assessment_coverage", name: "Assessment coverage" },
  sessionCompletionRate: { id: "metric_session_completion", name: "Session completion" },
  expenditure: { id: "metric_expenditure", name: "Expenditure" },
} as const satisfies Record<HistoricalMetricKey, { id: string; name: string }>;

export const metricKeys = Object.keys(metricDefinitions) as HistoricalMetricKey[];

/** Keep the lookup separate from the serialisable summary. */
export function buildEvidenceLookup(
  summary: Pick<AnalyticalSummary, "metrics" | "alerts" | "dataGaps">,
  observations: readonly FieldObservation[] = [],
): ReadonlyMap<string, Evidence> {
  const lookup = new Map<string, Evidence>();
  function add(entry: Evidence) {
    const id = entry.data.id;
    if (lookup.has(id)) throw new Error(`Duplicate evidence ID: ${id}`);
    lookup.set(id, entry);
  }

  for (const data of summary.metrics) add({ type: "metric", data });
  for (const data of summary.alerts) add({ type: "alert", data });
  for (const data of summary.dataGaps) add({ type: "data_gap", data });
  for (const data of observations) add({ type: "observation", data });

  for (const finding of [...summary.alerts, ...summary.dataGaps]) {
    for (const id of finding.relatedMetricIds) {
      if (lookup.get(id)?.type !== "metric") {
        throw new Error(`Invalid metric reference: ${id}`);
      }
    }
  }
  return lookup;
}
