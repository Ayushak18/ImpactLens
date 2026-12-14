import { hasValidEvidence } from "./validate-evidence";
import { z } from "zod";
import { evidenceSchema } from "@/features/analytics/schemas/evidence.schema";
import type { AISectionState } from "./components/ai-section";
import { aiResponseSchema } from "./schemas/ai-response.schema";
import type { InsightsRequest } from "./schemas/insights-api";

const successSchema = z.object({
  success: z.literal(true),
  result: aiResponseSchema,
  evidence: z.array(evidenceSchema),
});

const invalidResponse = "The generated insights could not be verified.";

export async function requestInsights(
  { programme, records, fieldObservations }: InsightsRequest,
  signal: AbortSignal,
): Promise<AISectionState> {
  const response = await fetch("/api/programme/insights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ programme, records, fieldObservations }),
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error("AI insights unavailable");

  const parsed = successSchema.safeParse(body);
  if (!parsed.success) throw new Error(invalidResponse);
  const { result, evidence } = parsed.data;
  const sources = new Map(evidence.map(item => [item.data.id, item]));
  if (sources.size !== evidence.length || !hasValidEvidence(result, sources)) {
    throw new Error(invalidResponse);
  }
  return { status: "ready", result, evidence: sources };
}
