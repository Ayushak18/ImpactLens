import type { AnalysisResponse } from "@/features/analytics/schemas/analysis.schema";
import { analyzeProgramme } from "@/features/analytics/services/analyze-programme";

function errorResponse(status: number, code: string, message: string) {
  const result: AnalysisResponse = {
    success: false,
    errors: [{ severity: "error", code, message }],
  };
  return Response.json(result, { status });
}

export async function POST(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return errorResponse(415, "UNSUPPORTED_MEDIA_TYPE", "Send programme data as application/json.");
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return errorResponse(400, "INVALID_JSON", "Send a valid JSON request body.");
  }

  try {
    const result = analyzeProgramme(input);
    return Response.json(result, { status: result.success ? 200 : 422 });
  } catch {
    return errorResponse(500, "INTERNAL_SERVER_ERROR", "Unable to analyse programme data.");
  }
}
