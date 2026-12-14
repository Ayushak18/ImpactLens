import { z } from "zod";
import { analysisRequestSchema } from "@/features/analytics/schemas/analysis.schema";
import type { Evidence } from "@/features/analytics/types/analytics.types";
import type { ValidationError } from "@/features/data-processing/types/validation.types";
import { MAX_OBSERVATION_CHARACTERS } from "@/features/programme/schemas/field-observation.schema";
import type { AIAnalysisResult } from "./ai-response.schema";

export const insightsRequestSchema = analysisRequestSchema.extend({
  fieldObservations: z.string().max(MAX_OBSERVATION_CHARACTERS).default(""),
});

export type InsightsRequest = z.input<typeof insightsRequestSchema>;

export type InsightsResponse =
  | { success: true; result: AIAnalysisResult; evidence: Evidence[] }
  | { success: false; errors: ValidationError[]; retryAfterSeconds?: number };
