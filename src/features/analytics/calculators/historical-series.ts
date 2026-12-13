import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import type { HistoricalTimeSeries, HistoricalValue } from "../types/analytics.types";
import {
  calculateAssessmentCoverage,
  calculateChildrenPerTeacher,
  calculateSessionCompletionRate,
} from "./programme-metrics";

/** Preserve uploaded months, including null values, in validated chronological order. */
export function generateHistoricalTimeSeries(
  records: readonly ProgrammeRecord[],
): HistoricalTimeSeries {
  function series(select: (record: ProgrammeRecord) => number | null): HistoricalValue[] {
    return records.map((record) => ({ month: record.month, value: select(record) }));
  }

  return {
    enrolment: series((r) => r.enrolled),
    attendance: series((r) => r.attendance),
    readingScore: series((r) => r.reading_score),
    teachers: series((r) => r.teachers),
    childrenPerTeacher: series(calculateChildrenPerTeacher),
    assessmentCoverage: series(calculateAssessmentCoverage),
    sessionCompletionRate: series(calculateSessionCompletionRate),
    expenditure: series((r) => r.expenditure),
  };
}
