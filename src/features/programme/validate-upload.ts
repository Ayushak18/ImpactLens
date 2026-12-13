import type { ValidationResult } from "@/features/data-processing/types/validation.types";
import { validateFile } from "@/features/data-processing/validators/file.validator";

export async function validateUpload(file: File, signal: AbortSignal): Promise<ValidationResult> {
  const [first, ...rest] = validateFile(file);
  if (first) {
    return { success: false, records: [], errors: [first, ...rest], warnings: [] };
  }

  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/programme/validate", { method: "POST", body, signal });
  const result: ValidationResult = await response.json();
  if (
    result.success !== response.ok ||
    !Array.isArray(result.warnings) ||
    !Array.isArray(result.errors) ||
    !Array.isArray(result.records) ||
    !(result.success ? result.records.length : result.errors.length)
  ) {
    throw new Error("Unexpected validation response");
  }
  return result;
}
