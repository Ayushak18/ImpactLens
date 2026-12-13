import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import { normaliseRecord } from "../normalizers/record.normalizer";
import { parseCsv } from "../parsers/csv.parser";
import type {
  ValidationError,
  ValidationResult,
  ValidationWarning,
} from "../types/validation.types";
import { validateDataset } from "../validators/dataset.validator";
import { validateFile } from "../validators/file.validator";
import { validateHeaders } from "../validators/header.validator";
import { validateRecord } from "../validators/record.validator";

function failure(
  errors: [ValidationError, ...ValidationError[]],
  warnings: ValidationWarning[] = [],
): ValidationResult {
  return { success: false, records: [], errors, warnings };
}

export async function validateProgrammeFile(file: File): Promise<ValidationResult> {
  const [fileError, ...otherErrors] = validateFile(file);
  if (fileError) return failure([fileError, ...otherErrors]);

  let text: string;
  try {
    text = await file.text();
  } catch {
    return failure([
      {
        severity: "error",
        code: "FILE_READ_ERROR",
        message: "Unable to read the CSV file. Please upload it again.",
      },
    ]);
  }

  const parsed = parseCsv(text);
  if (!parsed.success) return failure(parsed.errors);

  const headers = validateHeaders(parsed.headers);
  if (!headers.success) return failure(headers.errors);

  const records: ProgrammeRecord[] = [];
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  for (const { rowNumber, values } of parsed.rows) {
    const normalised = normaliseRecord(headers.headers, values, rowNumber);
    if (!normalised.success) {
      errors.push(...normalised.errors);
      continue;
    }

    const result = validateRecord(normalised.record, rowNumber);
    warnings.push(...result.warnings);
    if (result.success) records.push(...result.records);
    else errors.push(...result.errors);
  }

  // Rejected rows could otherwise appear to be missing reporting periods.
  const [first, ...rest] = errors;
  if (first) return failure([first, ...rest], warnings);

  const dataset = validateDataset(records);
  return { ...dataset, warnings: [...warnings, ...dataset.warnings] };
}
