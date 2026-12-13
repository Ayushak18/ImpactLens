import type { ValidationError } from "../types/validation.types";

export const MAX_FILE_SIZE = 1024 * 1024;

export function validateFile(file: File): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!file.name.toLowerCase().endsWith(".csv")) {
    errors.push({
      severity: "error",
      code: "INVALID_FILE_TYPE",
      message: "Only CSV files are supported.",
    });
  }

  if (file.size === 0) {
    errors.push({
      severity: "error",
      code: "EMPTY_FILE",
      message: "The uploaded file is empty.",
    });
  }

  if (file.size > MAX_FILE_SIZE) {
    errors.push({
      severity: "error",
      code: "FILE_TOO_LARGE",
      message: "The uploaded file exceeds the 1 MB limit.",
    });
  }

  return errors;
}
