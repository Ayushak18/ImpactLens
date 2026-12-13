import { z } from "zod";
import type { Programme } from "@/features/programme/schemas/programme.schema";
import type { ProgrammeRecord } from "@/features/programme/schemas/programme-record.schema";

const finding = z.object({ id: z.string(), title: z.string(), description: z.string() });
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const dashboardSchema = z.object({
  success: z.literal(true),
  summary: z.object({
    period: z.object({ start: month, end: month }),
    recordCount: z.number().int().positive(),
    alerts: z.array(finding),
    dataGaps: z.array(finding.extend({
      category: z.enum(["missing_data", "unavailable_calculation", "limited_evidence", "model_limitation"]),
      relatedMetricIds: z.array(z.string()),
    })),
    metrics: z.array(z.object({
      id: z.string(),
      name: z.string(),
      unit: z.enum(["count", "percent", "score", "ratio", "currency"]),
      history: z.array(z.object({ month, value: z.number().nullable() })).min(1),
      initial: z.number().nullable(),
      current: z.number().nullable(),
      change: z.number().nullable(),
      changeUnit: z.enum(["percent", "percentage_points", "points", "absolute"]),
    })).min(1),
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
