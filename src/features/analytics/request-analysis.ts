import { z } from "zod";
import type { Programme } from "@/features/programme/schemas/programme.schema";
import type { ProgrammeRecord } from "@/features/programme/schemas/programme-record.schema";

// Validate the part of the response rendered by the setup screen.
const previewSchema = z.object({
  success: z.literal(true),
  summary: z.object({
    period: z.object({ start: z.string(), end: z.string() }),
    recordCount: z.number().int().positive(),
    metrics: z.array(z.object({
      id: z.string(),
      name: z.string(),
      unit: z.enum(["count", "percent", "score", "ratio", "currency"]),
      current: z.number().nullable(),
    })).min(1),
  }),
});

export type AnalysisPreview = z.infer<typeof previewSchema>["summary"];

export class AnalysisError extends Error {}

export async function requestAnalysis(
  programme: Programme,
  records: ProgrammeRecord[],
  signal: AbortSignal,
): Promise<AnalysisPreview> {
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
  const parsed = previewSchema.safeParse(await response.json());
  if (!parsed.success) throw new AnalysisError("Incomplete analysis response. Please try again.");
  return parsed.data.summary;
}
