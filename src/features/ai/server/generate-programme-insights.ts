import { hasSupportedNumericalClaims } from "./validate-numerical-claims";
import "server-only";
import { APIConnectionError, APIConnectionTimeoutError, APIError } from "groq-sdk";
import { z } from "zod";
import { systemPrompt } from "../prompts/system-prompt";
import { aiResponseSchema, type AIAnalysisResult } from "../schemas/ai-response.schema";
import { aiInputSchema, type AIInput, type PreparedAnalysis } from "./analysis-input";
import { createGroqClient } from "./groq-client";
import { quotaScope, recordRateLimit, reserveRequest } from "./groq-rate-limit";
import { hasValidEvidence } from "../validate-evidence";

export type InsightResult =
  | { success: true; result: AIAnalysisResult }
  | { success: false; code: "RATE_LIMITED"; retryAfterSeconds: number }
  | { success: false; code: "INVALID_INPUT" | "INVALID_KEY" | "TIMEOUT" |
      "PROVIDER_UNAVAILABLE" | "INVALID_JSON" | "INVALID_RESPONSE" | "INVALID_EVIDENCE" };

// Groq receives the strict object shape. Zod enforces the remaining constraints locally.
const schema = z.toJSONSchema(aiResponseSchema, {
  override({ jsonSchema }) {
    for (const key of ["pattern", "minLength", "minItems", "maxItems"]) {
      delete jsonSchema[key];
    }
  },
});

function buildRequest(input: AIInput, model: string) {
  return {
    model,
    messages: [
      { role: "system" as const, content: systemPrompt },
      { role: "user" as const, content: JSON.stringify(input) },
    ],
    response_format: {
      type: "json_schema" as const,
      json_schema: { name: "programme_insights", strict: true, schema },
    },
    temperature: 0,
    max_completion_tokens: 4096,
  };
}

function parseResponse(content: string, input: AIInput, evidence: PreparedAnalysis["evidence"]): InsightResult {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return { success: false, code: "INVALID_JSON" };
  }
  const parsed = aiResponseSchema.safeParse(value);
  if (!parsed.success) return { success: false, code: "INVALID_RESPONSE" };
  if (!hasValidEvidence(parsed.data, evidence) || !hasSupportedNumericalClaims(parsed.data, input)) {
    return { success: false, code: "INVALID_EVIDENCE" };
  }
  return { success: true, result: parsed.data };
}

// Keep the original lookup paired with the input. Only input goes to Groq.
export async function generateProgrammeInsights(
  { input, evidence }: PreparedAnalysis,
  apiKey: string,
): Promise<InsightResult> {
  const validated = aiInputSchema.safeParse(input);
  if (!validated.success) return { success: false, code: "INVALID_INPUT" };
  const provider = createGroqClient(apiKey);
  if (!provider) return { success: false, code: "INVALID_KEY" };
  const { model, client } = provider;
  const scope = quotaScope(model, apiKey);
  const request = buildRequest(validated.data, model);

  for (let attempt = 0; attempt < 2; attempt++) {
    const wait = reserveRequest(scope);
    if (wait) return { success: false, code: "RATE_LIMITED", retryAfterSeconds: wait };
    try {
      // Disable implicit SDK retries so each attempt consumes a local slot.
      const response = await client.chat.completions.create(request, { maxRetries: 0 });
      const choice = response.choices?.[0];
      if (choice?.finish_reason !== "stop" || !choice.message?.content) {
        return { success: false, code: "INVALID_RESPONSE" };
      }
      return parseResponse(choice.message.content, validated.data, evidence);
    } catch (error) {
      if (error instanceof APIError && (error.status === 401 || error.status === 403)) {
        return { success: false, code: "INVALID_KEY" };
      }
      if (error instanceof APIError && error.status === 429) {
        const retryAfterSeconds = recordRateLimit(scope, error.headers?.get("retry-after") ?? null);
        return { success: false, code: "RATE_LIMITED", retryAfterSeconds };
      }
      if (error instanceof APIConnectionTimeoutError || (error instanceof APIError && error.status === 408)) {
        return { success: false, code: "TIMEOUT" };
      }
      const transient = error instanceof APIConnectionError ||
        (error instanceof APIError && (error.status ?? 0) >= 500);
      if (!transient || attempt > 0) break;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  return { success: false, code: "PROVIDER_UNAVAILABLE" };
}
