import {
  programmeRecordSchema,
  type ProgrammeRecord,
} from "../../programme/schemas/programme-record.schema";
import type { ValidationError } from "../types/validation.types";

type Header = keyof ProgrammeRecord;
const requiredHeaders = programmeRecordSchema.keyof().options;
const allowedHeaders = new Set<string>(requiredHeaders);

export type HeaderValidationResult =
  | { success: true; headers: Header[] }
  | { success: false; errors: [ValidationError, ...ValidationError[]] };

function isHeader(name: string): name is Header {
  return allowedHeaders.has(name);
}

export function validateHeaders(rawHeaders: readonly string[]): HeaderValidationResult {
  const headers: Header[] = [];
  const seen = new Set<string>();
  const errors: ValidationError[] = [];

  rawHeaders.forEach((raw, index) => {
    const name = raw.trim();
    if (!name) {
      errors.push({
        severity: "error",
        code: "EMPTY_HEADER",
        message: `Column ${index + 1} has no header.`,
      });
      return;
    }

    if (seen.has(name)) {
      errors.push({
        severity: "error",
        code: "DUPLICATE_HEADER",
        field: name,
        message: `Column ${index + 1} repeats the header "${name}".`,
      });
      return;
    }
    seen.add(name);

    if (isHeader(name)) {
      headers.push(name);
    } else {
      errors.push({
        severity: "error",
        code: "UNEXPECTED_HEADER",
        field: name,
        message: `Column ${index + 1} has an unexpected header "${name}".`,
      });
    }
  });

  for (const name of requiredHeaders) {
    if (!seen.has(name)) {
      errors.push({
        severity: "error",
        code: "MISSING_HEADER",
        field: name,
        message: `Missing required column "${name}".`,
      });
    }
  }

  const [first, ...rest] = errors;
  if (first) return { success: false, errors: [first, ...rest] };
  return { success: true, headers };
}
