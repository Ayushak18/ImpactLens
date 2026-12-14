import { isGroqKey } from "./groq-key";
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

const invalidKey = "Select Edit inputs and check your Groq API key and model access.";
const invalidResponse = "The generated insights could not be verified.";

function rateLimitError(retryAt: number) {
  return new InsightsError("The AI request limit was reached.", true, retryAt);
}

function responseError(response: Response, body: unknown) {
  const details = z.object({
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
    case 401:
      return new InsightsError(invalidKey, false);
  }
  return new InsightsError("The AI service is temporarily unavailable.");
}

export async function requestInsights(
  { programme, records, fieldObservations }: InsightsRequest,
  signal: AbortSignal,
  apiKey: string,
): Promise<AISectionState> {
  if (!isGroqKey(apiKey)) throw new InsightsError(invalidKey, false);
  const response = await fetch("/api/programme/insights", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    redirect: "error",
    cache: "no-store",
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
