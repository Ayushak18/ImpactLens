import { programmeRecordSchema } from "../../programme/schemas/programme-record.schema";
import type {
  NormalisedRecord,
  NumberNormalisationResult,
  RecordNormalisationResult,
} from "../types/normalisation.types";
import type { ValidationError } from "../types/validation.types";

const numericPattern = /^-?\d+(?:\.\d+)?$/;
const requiredFields = programmeRecordSchema.keyof().options;

export function normaliseNumber(rawValue: string): NumberNormalisationResult {
  const text = rawValue.trim();
  if (text === "") return { success: true, value: null };

  if (!numericPattern.test(text)) {
    return { success: false, message: "Expected a valid numerical value." };
  }

  const value = Number(text);
  const underflow = value === 0 && /[1-9]/.test(text);
  if (!Number.isFinite(value) || underflow) {
    return {
      success: false,
      message: "Numerical value is outside the supported range.",
    };
  }

  return { success: true, value };
}

function hasAllFields(
  record: Partial<NormalisedRecord>,
): record is NormalisedRecord {
  return requiredFields.every((field) => record[field] !== undefined);
}

export function normaliseRecord(
  headers: readonly (keyof NormalisedRecord)[],
  row: readonly string[],
  rowNumber: number,
): RecordNormalisationResult {
  if (row.length !== headers.length) {
    return {
      success: false,
      errors: [{
        severity: "error",
        code: "COLUMN_COUNT_MISMATCH",
        row: rowNumber,
        message: `Expected ${headers.length} columns but found ${row.length}.`,
      }],
    };
  }

  const record: Partial<NormalisedRecord> = {};
  const errors: ValidationError[] = [];
  headers.forEach((field, index) => {
    const raw = row[index];
    if (field === "month") {
      record.month = raw.trim();
      return;
    }

    const result = normaliseNumber(raw);
    if (result.success) {
      record[field] = result.value;
    } else {
      errors.push({
        severity: "error",
        code: "INVALID_NUMBER",
        message: result.message,
        field,
        row: rowNumber,
      });
    }
  });

  const [first, ...rest] = errors;
  if (first) return { success: false, errors: [first, ...rest] };
  if (!hasAllFields(record)) {
    return {
      success: false,
      errors: [{
        severity: "error",
        code: "MISSING_HEADER",
        row: rowNumber,
        message: "The record is missing required columns.",
      }],
    };
  }
  return { success: true, record };
}
