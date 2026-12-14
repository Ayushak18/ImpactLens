import { z } from "zod";
import type { Programme } from "@/features/programme/schemas/programme.schema";
import type { ProgrammeRecord } from "@/features/programme/schemas/programme-record.schema";
import { alertSchema, dataGapSchema, metricSchema, reportingMonthSchema } from "./schemas/evidence.schema";

const dashboardSchema = z.object({
  success: z.literal(true),
  summary: z.object({
    period: z.object({ start: reportingMonthSchema, end: reportingMonthSchema }),
    recordCount: z.number().int().positive(),
    alerts: z.array(alertSchema),
    dataGaps: z.array(dataGapSchema),
    metrics: z.array(metricSchema).min(1),
  }),
});

export type DashboardSummary = z.infer<typeof dashboardSchema>["summary"];

export class AnalysisError extends Error {}

export async function requestAnalysis(
  programme: Programme,
  records: ProgrammeRecord[],
  signal: AbortSignal,
): Promise<DashboardSummary> {
  const response = await fetch("/api/programme/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ programme, records }),
    signal,
  });
  if (!response.ok) {
    throw new AnalysisError(response.status === 422
      ? "Check your programme details and monthly records before trying again."
      : "Analysis is unavailable. Please try again.");
  }
  const parsed = dashboardSchema.safeParse(await response.json());
  if (!parsed.success) throw new AnalysisError("Incomplete analysis response. Please try again.");
  return parsed.data.summary;
}
