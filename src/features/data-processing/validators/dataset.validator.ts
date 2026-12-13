import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import type {
  ValidationError,
  ValidationResult,
  ValidationWarning,
} from "../types/validation.types";

function getMonthIndex(month: string): number {
  const [year, number] = month.split("-").map(Number);
  return year * 12 + number - 1;
}

function formatMonth(index: number): string {
  const year = String(Math.floor(index / 12)).padStart(4, "0");
  const month = String((index % 12) + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function detectMissingPeriods(months: readonly string[]): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  for (let i = 1; i < months.length; i++) {
    const previous = getMonthIndex(months[i - 1]);
    const current = getMonthIndex(months[i]);
    const missing = current - previous - 1;
    if (missing === 0) continue;

    const first = formatMonth(previous + 1);
    warnings.push({
      severity: "warning",
      code: "MISSING_REPORTING_PERIOD",
      field: "month",
      month: first,
      message: missing === 1
        ? `Reporting data for ${first} is missing.`
        : `Missing ${missing} reporting months from ${first} through ${formatMonth(current - 1)}.`,
    });
  }
  return warnings;
}

/** Expects records that have passed individual month and metric validation. */
export function validateDataset(
  records: readonly ProgrammeRecord[],
): ValidationResult {
  if (records.length === 0) {
    return {
      success: false,
      records: [],
      errors: [
        {
          severity: "error",
          code: "EMPTY_DATASET",
          message: "Include at least one monthly programme record.",
        },
      ],
      warnings: [],
    };
  }

  const sorted = [...records].sort((a, b) => a.month.localeCompare(b.month));
  const months = new Set<string>();
  const duplicates = new Set<string>();
  for (const { month } of sorted) {
    if (months.has(month)) duplicates.add(month);
    months.add(month);
  }

  const warnings = detectMissingPeriods([...months]);
  if (months.size === 1) {
    warnings.push({
      severity: "warning",
      code: "INSUFFICIENT_HISTORY",
      field: "month",
      message: "At least two reporting months are required for historical comparisons.",
    });
  }

  const errors = Array.from(duplicates, (month): ValidationError => ({
    severity: "error",
    code: "DUPLICATE_MONTH",
    field: "month",
    month,
    message: `Multiple records exist for ${month}. Keep one record per month.`,
  }));
  const [first, ...rest] = errors;
  if (first) {
    return { success: false, records: [], errors: [first, ...rest], warnings };
  }
  return { success: true, records: sorted, errors: [], warnings };
}
