import { isGroqKey } from "@/features/ai/groq-key";
import { citedEvidence } from "@/features/ai/validate-evidence";
import type { InsightsResponse } from "@/features/ai/schemas/insights-api";
import { prepareAIInput } from "@/features/ai/server/analysis-input";
import { generateProgrammeInsights } from "@/features/ai/server/generate-programme-insights";

function respond(body: InsightsResponse, status: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (!body.success && body.retryAfterSeconds) {
    headers.set("Retry-After", String(body.retryAfterSeconds));
  }
  return Response.json(body, { status, headers });
}

function failure(status: number, code: string, message: string, retryAfterSeconds?: number) {
  return respond({
    success: false,
    errors: [{ severity: "error", code, message }],
    retryAfterSeconds,
  }, status);
}

export async function POST(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return failure(415, "UNSUPPORTED_MEDIA_TYPE", "Send programme data as application/json.");
  }

  const authorization = request.headers.get("authorization");
  const apiKey = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!apiKey || !isGroqKey(apiKey)) {
    return failure(401, "INVALID_KEY", "Provide a valid Groq API key for AI insights.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure(400, "INVALID_JSON", "Send a valid JSON request body.");
  }

  try {
    const prepared = prepareAIInput(body);
    if (!prepared.success) return respond(prepared, 422);

    const analysis = await generateProgrammeInsights(prepared, apiKey);
    if (!analysis.success) {
      switch (analysis.code) {
        case "RATE_LIMITED":
          return failure(429, analysis.code, "Please wait before requesting insights again.", analysis.retryAfterSeconds);
        case "TIMEOUT":
          return failure(504, analysis.code, "The insights request timed out.");
        case "INVALID_KEY":
          return failure(401, analysis.code, "Check your Groq API key and model access.");
        case "PROVIDER_UNAVAILABLE":
          return failure(503, analysis.code, "AI insights are currently unavailable.");
        case "INVALID_INPUT":
          return failure(500, analysis.code, "Unable to prepare programme insights.");
        case "INVALID_JSON":
        case "INVALID_RESPONSE":
        case "INVALID_EVIDENCE":
          return failure(502, "INVALID_AI_RESPONSE", "The generated insights could not be verified.");
      }
    }

    const { result } = analysis;
    const evidence = citedEvidence(result, prepared.evidence);
    return respond({ success: true, result, evidence }, 200);
  } catch {
    return failure(500, "INTERNAL_SERVER_ERROR", "Unable to generate programme insights.");
  }
}
