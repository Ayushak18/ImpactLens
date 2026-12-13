import type { z } from "zod";
import { validateDataset } from "../../data-processing/validators/dataset.validator";
import { getRecordWarnings } from "../../data-processing/validators/record.validator";
import { analysisRequestSchema, type AnalysisResponse } from "../schemas/analysis.schema";
import { generateAnalyticalSummary } from "./analytics.service";

export function analyzeProgramme(input: unknown): AnalysisResponse {
  const parsed = analysisRequestSchema.safeParse(input);
  if (!parsed.success) return invalidAnalysisInput(parsed.error);
  return analyzeValidatedProgramme(parsed.data);
}

export function invalidAnalysisInput(error: z.ZodError): Extract<AnalysisResponse, { success: false }> {
  return {
    success: false,
    errors: error.issues.map(issue => ({
      severity: "error",
      code: issue.path[0] === "records" && issue.path.length === 1 && issue.code === "too_big"
        ? "TOO_MANY_RECORDS"
        : "INVALID_INPUT",
      field: issue.path.join(".") || "body",
      message: issue.message,
    })),
  };
}

// Call only after validating with analysisRequestSchema or its insights extension.
export function analyzeValidatedProgramme(
  { programme, records }: z.infer<typeof analysisRequestSchema>,
): AnalysisResponse {
  const dataset = validateDataset(records);
  if (!dataset.success) return { success: false, errors: dataset.errors };

  const warnings = records.flatMap((record, i) => getRecordWarnings(record, i + 1));
  const summary = generateAnalyticalSummary(dataset.records, [...warnings, ...dataset.warnings]);
  return { success: true, programme, summary };
}
