import type { Evidence } from "@/features/analytics/types/analytics.types";
import type { AIAnalysisResult } from "../schemas/ai-response.schema";

// Zod checks required references, uniqueness and links within the response.
// Here we resolve references against the original sources for this request.
export function hasValidEvidence(
  result: AIAnalysisResult,
  evidence: ReadonlyMap<string, Evidence>,
): boolean {
  for (const insight of result.insights) {
    if (evidence.has(insight.id)) return false;
    for (const id of insight.evidence_ids) {
      if (!evidence.has(id)) return false;
    }
  }

  if (result.recommendations.some(item => evidence.has(item.id))) return false;

  // AI explanations supplement the original gaps, which remain in the lookup.
  return result.data_gaps.every(gap => evidence.get(gap.evidence_id)?.type === "data_gap");
}
