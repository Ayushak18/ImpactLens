import type { Alert, HistoricalTimeSeries, ProgrammeMetrics } from "../types/analytics.types";
import { metricDefinitions as metrics } from "../evidence";

// Review prompts for this prototype. These are not programme performance standards.
export const defaultAlertThresholds = {
  attendanceDropPoints: 0,
  coverageDropPoints: 0,
  minimumSessionCompletion: 90,
  expenditureChangePercent: 20,
} as const;

export type AlertThresholds = {
  [K in keyof typeof defaultAlertThresholds]: number;
};

// Retain the original value if rounding would hide a difference.
function display(value: number, reference: number): string {
  const rounded = value.toFixed(2);
  return rounded === reference.toFixed(2) ? String(value) : String(Number(rounded));
}

export function detectAlerts(
  comparisons: ProgrammeMetrics,
  history: HistoricalTimeSeries,
  overrides: Partial<AlertThresholds> = {},
): Alert[] {
  const limits = { ...defaultAlertThresholds, ...overrides };
  if (Object.values(limits).some((limit) => !Number.isFinite(limit) || limit < 0)) {
    throw new RangeError("Alert thresholds must be finite, non-negative numbers.");
  }
  const alerts: Alert[] = [];

  // Compare successive known observations. Cite the actual dates, even across gaps.
  function flagDecline(key: "attendance" | "assessmentCoverage", threshold: number) {
    let previous: { month: string; value: number } | undefined;
    let latestDrop: string | undefined;
    for (const { month, value } of history[key]) {
      if (value === null) continue;
      if (previous && previous.value > value && previous.value - value >= threshold) {
        latestDrop = `${display(previous.value, value)}% in ${previous.month} to ${display(value, previous.value)}% in ${month}`;
      }
      previous = { month, value };
    }

    if (latestDrop) {
      alerts.push({
        id: key === "attendance" ? "alert_declining_attendance" : "alert_declining_coverage",
        title: `${metrics[key].name} declined during the period`,
        description: `The latest flagged drop was from ${latestDrop}.`,
        relatedMetricIds: [metrics[key].id],
      });
    }
  }

  flagDecline("attendance", limits.attendanceDropPoints);
  flagDecline("assessmentCoverage", limits.coverageDropPoints);

  const { enrolment, childrenPerTeacher, sessionCompletionRate, expenditure } = comparisons;
  if (
    enrolment.initial !== null && enrolment.current !== null &&
    enrolment.current > enrolment.initial &&
    childrenPerTeacher.initial !== null && childrenPerTeacher.current !== null &&
    childrenPerTeacher.current > childrenPerTeacher.initial
  ) {
    alerts.push({
      id: "alert_teaching_capacity",
      title: "Review teaching capacity",
      description: `Enrolment rose from ${enrolment.initial} to ${enrolment.current} and children per teacher rose from ${display(childrenPerTeacher.initial, childrenPerTeacher.current)} to ${display(childrenPerTeacher.current, childrenPerTeacher.initial)}.`,
      relatedMetricIds: [metrics.enrolment.id, metrics.teachers.id, metrics.childrenPerTeacher.id],
    });
  }

  const completion = sessionCompletionRate.current;
  if (completion !== null && completion < limits.minimumSessionCompletion) {
    alerts.push({
      id: "alert_low_session_completion",
      title: "Review session delivery",
      description: `Latest session completion was ${display(completion, limits.minimumSessionCompletion)}%, below the review threshold of ${limits.minimumSessionCompletion}%.`,
      relatedMetricIds: [metrics.sessionCompletionRate.id],
    });
  }

  const change = expenditure.change;
  if (change !== null && change !== 0 && Math.abs(change) >= limits.expenditureChangePercent) {
    alerts.push({
      id: "alert_expenditure_change",
      title: "Review expenditure change",
      description: `Monthly expenditure changed by ${display(change, 0)}% between the first and last reports. The review threshold is ${limits.expenditureChangePercent}% in either direction.`,
      relatedMetricIds: [metrics.expenditure.id],
    });
  }
  return alerts;
}
