import { getMonthIndex } from "../../programme/reporting-month";
import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import type {
  ChangeUnit,
  MetricComparison,
  MetricUnit,
  ProgrammeMetrics,
} from "../types/analytics.types";
import {
  calculatePercentage,
  calculatePercentageChange,
  calculatePercentagePointChange,
  calculateRatio,
} from "./math";

export function calculateChildrenPerTeacher(record: ProgrammeRecord): number | null {
  return calculateRatio(record.enrolled, record.teachers);
}

export function calculateAssessmentCoverage(record: ProgrammeRecord): number | null {
  return calculatePercentage(record.assessed, record.enrolled);
}

export function calculateSessionCompletionRate(record: ProgrammeRecord): number | null {
  return calculatePercentage(record.sessions_conducted, record.sessions_planned);
}

/** Only report a total when every month in the period is accounted for. */
export function calculateTotalExpenditure(
  records: readonly ProgrammeRecord[],
): number | null {
  if (records.length === 0) return null;

  let total = 0;
  let expectedMonth = getMonthIndex(records[0].month);
  for (const { month, expenditure } of records) {
    if (expenditure === null || getMonthIndex(month) !== expectedMonth) {
      return null;
    }
    total += expenditure;
    expectedMonth++;
  }
  return Number.isFinite(total) ? total : null;
}

/** Expects validated records in chronological order, with one record per month. */
export function calculateProgrammeMetrics(
  records: readonly ProgrammeRecord[],
): ProgrammeMetrics {
  const first = records[0];
  const last = records.at(-1);

  function compare(
    select: (record: ProgrammeRecord) => number | null,
    unit: MetricUnit,
    changeUnit: ChangeUnit,
  ): MetricComparison {
    const initial = first ? select(first) : null;
    const current = last ? select(last) : null;
    let change: number | null = null;

    if (records.length > 1 && initial !== null && current !== null) {
      switch (changeUnit) {
        case "percent":
          change = calculatePercentageChange(initial, current);
          break;
        case "percentage_points":
          change = calculatePercentagePointChange(initial, current);
          break;
        case "points":
        case "absolute":
          change = current - initial;
          break;
      }
    }

    return { initial, current, change, unit, changeUnit };
  }

  return {
    enrolment: compare((r) => r.enrolled, "count", "percent"),
    attendance: compare((r) => r.attendance, "percent", "percentage_points"),
    readingScore: compare((r) => r.reading_score, "score", "points"),
    teachers: compare((r) => r.teachers, "count", "absolute"),
    childrenPerTeacher: compare(calculateChildrenPerTeacher, "ratio", "percent"),
    assessmentCoverage: compare(calculateAssessmentCoverage, "percent", "percentage_points"),
    sessionCompletionRate: compare(calculateSessionCompletionRate, "percent", "percentage_points"),
    expenditure: compare((r) => r.expenditure, "currency", "percent"),
    totalExpenditure: calculateTotalExpenditure(records),
  };
}
