import {
  programmeRecordSchema,
  type ProgrammeRecord,
} from "../../programme/schemas/programme-record.schema";
import type { NormalisedRecord } from "../types/normalisation.types";
import type {
  ValidationError,
  ValidationResult,
  ValidationWarning,
} from "../types/validation.types";

const fields = programmeRecordSchema.keyof();
const labels = {
  month: "Reporting month",
  enrolled: "Enrolment",
  attendance: "Attendance",
  sessions_planned: "Planned sessions",
  sessions_conducted: "Conducted sessions",
  reading_score: "Reading score",
  assessed: "Children assessed",
  teachers: "Teacher count",
  expenditure: "Expenditure",
} satisfies Record<keyof ProgrammeRecord, string>;

function invalidMessage(field: keyof ProgrammeRecord): string {
  switch (field) {
    case "month":
      return "Enter a valid reporting month in YYYY-MM format.";
    case "attendance":
    case "reading_score":
      return `${labels[field]} must be between 0 and 100.`;
    case "expenditure":
      return "Expenditure must be a non-negative number.";
    default:
      return `${labels[field]} must be a non-negative whole number.`;
  }
}

export function validateRecord(
  record: NormalisedRecord,
  row: number,
): ValidationResult {
  const result = programmeRecordSchema.safeParse(record);
  const errors: ValidationError[] = [];

  if (!result.success) {
    const month = programmeRecordSchema.shape.month.safeParse(record.month).data;
    for (const issue of result.error.issues) {
      const field = fields.safeParse(issue.path[0]).data;
      if (!field) {
        errors.push({
          severity: "error",
          code: "INVALID_RECORD",
          message: "Invalid programme record.",
          row,
          month,
        });
        continue;
      }
      const exceedsEnrolment = field === "assessed" && issue.code === "custom";
      if (exceedsEnrolment && errors.some((e) => e.field === "enrolled")) {
        continue;
      }
      errors.push({
        severity: "error",
        code: exceedsEnrolment
          ? "ASSESSED_EXCEEDS_ENROLMENT"
          : `INVALID_${field.toUpperCase()}`,
        message: exceedsEnrolment ? issue.message : invalidMessage(field),
        field,
        row,
        month,
      });
    }
  }

  const warnings = getRecordWarnings(record, row, errors);
  if (!result.success) {
    const [first, ...rest] = errors;
    return { success: false, records: [], errors: [first, ...rest], warnings };
  }
  return { success: true, records: [result.data], errors: [], warnings };
}

/** Row numbers refer to the caller’s input order, before chronological sorting. */
export function getRecordWarnings(
  record: NormalisedRecord,
  row: number,
  errors: readonly ValidationError[] = [],
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const month = programmeRecordSchema.shape.month.safeParse(record.month).data;
  for (const field of fields.options) {
    if (record[field] === null) {
      warnings.push({
        severity: "warning",
        code: `MISSING_${field.toUpperCase()}`,
        message: `${labels[field]} is unavailable.`,
        field,
        row,
        month,
      });
    }
  }

  if (record.teachers === 0) {
    warnings.push({
      severity: "warning",
      code: "ZERO_TEACHERS",
      message: "Children per teacher cannot be calculated with zero teachers.",
      field: "teachers",
      row,
      month,
    });
  }

  const { sessions_planned: planned, sessions_conducted: conducted } = record;
  if (
    planned !== null &&
    conducted !== null &&
    conducted > planned &&
    !errors.some(
      ({ field }) => field === "sessions_planned" || field === "sessions_conducted",
    )
  ) {
    warnings.push({
      severity: "warning",
      code: "EXTRA_SESSIONS",
      message: "Sessions conducted exceed sessions planned. Check for additional sessions.",
      field: "sessions_conducted",
      row,
      month,
    });
  }

  return warnings;
}
