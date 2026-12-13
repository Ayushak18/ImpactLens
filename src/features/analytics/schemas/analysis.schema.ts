import { z } from "zod";
import { MAX_RECORDS } from "../../data-processing/limits";
import type { ValidationError } from "../../data-processing/types/validation.types";
import { programmeRecordSchema } from "../../programme/schemas/programme-record.schema";
import { programmeSchema, type Programme } from "../../programme/schemas/programme.schema";
import type { AnalyticalSummary } from "../types/analytics.types";

export const analysisRequestSchema = z.object({
  programme: programmeSchema,
  // Check the count before applying field-level validation to every record.
  records: z.array(z.unknown()).min(1).max(MAX_RECORDS).pipe(z.array(programmeRecordSchema)),
});

export type AnalysisResponse =
  | { success: true; programme: Programme; summary: AnalyticalSummary }
  | { success: false; errors: ValidationError[] };
