import { formatMonth, getMonthIndex } from "../../programme/reporting-month";
import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import { metricDefinitions as m } from "../evidence";
import type { DataGap, Metric } from "../types/analytics.types";
import { MIN_TREND_MONTHS } from "./trend.detector";

const inputs = {
  enrolled: ["Enrolment", m.enrolment.id, m.childrenPerTeacher.id, m.assessmentCoverage.id],
  attendance: ["Attendance", m.attendance.id],
  reading_score: ["Reading score", m.readingScore.id],
  teachers: ["Teacher count", m.teachers.id, m.childrenPerTeacher.id],
  assessed: ["Children assessed", m.assessmentCoverage.id],
  sessions_planned: ["Sessions planned", m.sessionCompletionRate.id],
  sessions_conducted: ["Sessions conducted", m.sessionCompletionRate.id],
  expenditure: ["Expenditure", m.expenditure.id],
} as const;

type Input = keyof typeof inputs;

export function detectDataGaps(
  records: readonly ProgrammeRecord[],
  metrics: readonly Metric[],
  totalExpenditure: number | null,
): DataGap[] {
  const gaps: DataGap[] = [];
  for (const field of Object.keys(inputs) as Input[]) {
    const months = records.filter((r) => r[field] === null).map((r) => r.month);
    if (!months.length) continue;
    const [label, ...relatedMetricIds] = inputs[field];
    gaps.push({
      category: "missing_data",
      id: `gap_missing_${field}`,
      title: `${label} missing`,
      description: `${label} was not reported for ${months.join(", ")}.`,
      relatedMetricIds,
    });
  }

  const allIds = metrics.map((metric) => metric.id);
  for (let i = 1; i < records.length; i++) {
    const before = records[i - 1].month;
    const after = records[i].month;
    const count = getMonthIndex(after) - getMonthIndex(before) - 1;
    if (count > 0) {
      gaps.push({
        category: "missing_data",
        id: `gap_period_${before}_${after}`,
        title: "Missing reporting period",
        description: count === 1
          ? `The file has no report for ${formatMonth(getMonthIndex(before) + 1)}.`
          : `The file has no reports from ${formatMonth(getMonthIndex(before) + 1)} through ${formatMonth(getMonthIndex(after) - 1)} (${count} months).`,
        relatedMetricIds: allIds,
      });
    }
  }

  const insufficient = metrics.filter((metric) => metric.trend === "insufficient_data");
  if (insufficient.length) {
    gaps.push({
      category: "limited_evidence",
      id: "gap_insufficient_history",
      title: "Insufficient trend data",
      description: `Trends require at least ${MIN_TREND_MONTHS} months and a value for every month in the reporting period.`,
      relatedMetricIds: insufficient.map((metric) => metric.id),
    });
  }

  const requirements = new Map<string, string>([
    [m.childrenPerTeacher.id, "enrolment and a teacher count above zero"],
    [m.assessmentCoverage.id, "the number assessed and enrolment above zero"],
    [m.sessionCompletionRate.id, "the number of sessions conducted and at least one planned session"],
  ]);
  for (const metric of metrics) {
    const required = requirements.get(metric.id);
    if (required) {
      const months = metric.history.filter((p) => p.value === null).map((p) => p.month);
      if (months.length) {
        gaps.push({
          category: "unavailable_calculation",
          id: `gap_calculation_${metric.id}`,
          title: `${metric.name} unavailable`,
          description: `For ${months.join(", ")}, check ${required}.`,
          relatedMetricIds: [metric.id],
        });
      }
    }
    if (records.length > 1 && metric.change === null) {
      gaps.push({
        category: "unavailable_calculation",
        id: `gap_change_${metric.id}`,
        title: `${metric.name} change unavailable`,
        description: metric.changeUnit === "percent" && metric.initial === 0
          ? "A percentage change cannot be calculated when the starting value is zero."
          : "Check that the first and last months both have usable values.",
        relatedMetricIds: [metric.id],
      });
    }
  }

  if (totalExpenditure === null) {
    gaps.push({
      category: "unavailable_calculation",
      id: "gap_total_expenditure",
      title: "Total expenditure unavailable",
      description: "Check the expenditure amount for every month, including any missing reports.",
      relatedMetricIds: [m.expenditure.id],
    });
  }

  const incomplete = records.filter((r) =>
    r.assessed !== null && r.enrolled !== null && r.assessed < r.enrolled,
  );
  if (incomplete.length) {
    gaps.push({
      category: "limited_evidence",
      id: "gap_assessment_coverage",
      title: "Incomplete assessment coverage",
      description: `Reading scores may not represent all enrolled children in ${incomplete.map((r) => r.month).join(", ")}.`,
      relatedMetricIds: [m.assessmentCoverage.id, m.readingScore.id],
    });
  }

  gaps.push(
    {
      category: "model_limitation",
      id: "gap_individual_progress",
      title: "Individual learning progress unavailable",
      description: "Monthly averages cannot show whether the same children improved over time.",
      relatedMetricIds: [m.readingScore.id],
    },
    {
      category: "model_limitation",
      id: "gap_centre_performance",
      title: "Centre-level performance unavailable",
      description: "Programme totals cannot identify which learning centres need support.",
      relatedMetricIds: allIds,
    },
    {
      category: "limited_evidence",
      id: "gap_causation",
      title: "Causes remain unknown",
      description: "These observations alone cannot establish what caused changes in reading scores.",
      relatedMetricIds: [m.readingScore.id],
    },
  );
  return gaps;
}
