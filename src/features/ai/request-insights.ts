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

export class InsightsError extends Error {
  constructor(message: string, readonly retryable = true, readonly retryAt?: number) {
    super(message);
  }
}

const invalidResponse = "The generated insights could not be verified.";

export function rateLimitError(retryAt: number) {
  return new InsightsError("The AI request limit was reached.", true, retryAt);
}

function responseError(response: Response, body: unknown) {
  const details = z.object({
    errors: z.array(z.object({ code: z.string() })).optional(),
    retryAfterSeconds: z.number().optional(),
  }).safeParse(body).data;
  switch (response.status) {
    case 429: {
      const delay = [Number(response.headers.get("Retry-After")), details?.retryAfterSeconds]
        .find(seconds => Number.isSafeInteger(seconds) && Number(seconds) > 0);
      return rateLimitError(Date.now() + (delay ?? 60) * 1000);
    }
    case 400:
    case 415:
    case 422:
      return new InsightsError("Edit your inputs and check the programme data and field observations.", false);
    case 504:
      return new InsightsError("The AI request timed out.");
    case 502:
      return new InsightsError(invalidResponse);
    case 503:
      if (details?.errors?.[0]?.code === "NOT_CONFIGURED") {
        return new InsightsError("AI insights have not been configured on this server.", false);
      }
  }
  return new InsightsError("The AI service is temporarily unavailable.");
}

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
  if (!response.ok) throw responseError(response, body);

  const parsed = successSchema.safeParse(body);
  if (!parsed.success) throw new InsightsError(invalidResponse);
  const { result, evidence } = parsed.data;
  const sources = new Map(evidence.map(item => [item.data.id, item]));
  if (sources.size !== evidence.length || !hasValidEvidence(result, sources)) {
    throw new InsightsError(invalidResponse);
  }
  return { status: "ready", result, evidence: sources };
}
