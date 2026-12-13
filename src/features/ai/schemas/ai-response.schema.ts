import { z } from "zod";
import { outputLimits } from "../output-limits";

const text = z.string().trim().min(1);
const evidenceId = text.regex(/^(metric|alert|gap|note)_\S+$/);
const distinct = (ids: string[]) => new Set(ids).size === ids.length;

export const executiveSummarySchema = text.refine(
  summary => summary.split(/\s+/).length <= outputLimits.summaryWords,
  `Executive summary must contain at most ${outputLimits.summaryWords} words.`,
);

export const insightSchema = z.strictObject({
  id: text,
  title: text,
  category: z.enum(["positive", "concern", "neutral", "insufficient_data"]),
  evidence_ids: z.array(evidenceId).min(1).max(outputLimits.evidencePerInsight)
    .refine(distinct, "Evidence references must be distinct."),
  interpretation: text,
  limitation: text,
});

export const recommendationSchema = z.strictObject({
  id: text,
  title: text,
  priority: z.enum(["high", "medium", "low"]),
  related_insight_ids: z.array(text).min(1).max(outputLimits.insights)
    .refine(distinct, "Related insight references must be distinct."),
  action: text,
  reason: text,
});

export const dataGapExplanationSchema = z.strictObject({
  evidence_id: text.regex(/^gap_\S+$/),
  description: text,
  impact: text,
});

// Check links within this response here. Resolving evidence needs the original analysis.
export const aiResponseSchema = z.strictObject({
  executive_summary: executiveSummarySchema,
  insights: z.array(insightSchema).max(outputLimits.insights),
  recommendations: z.array(recommendationSchema).max(outputLimits.recommendations),
  data_gaps: z.array(dataGapExplanationSchema).max(outputLimits.dataGaps),
}).superRefine(({ insights, recommendations, data_gaps }, ctx) => {
  const insightIds = new Set(insights.map(item => item.id));
  const ids = new Set<string>();
  for (const [key, entries] of Object.entries({ insights, recommendations })) {
    entries.forEach(({ id }, index) => {
      if (ids.has(id)) {
        ctx.addIssue({ code: "custom", path: [key, index, "id"], message: "Duplicate result ID." });
      }
      ids.add(id);
    });
  }

  recommendations.forEach((item, index) => {
    item.related_insight_ids.forEach((id, reference) => {
      if (!insightIds.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["recommendations", index, "related_insight_ids", reference],
          message: "Recommendation references an unknown insight.",
        });
      }
    });
  });

  if (!distinct(data_gaps.map(gap => gap.evidence_id))) {
    ctx.addIssue({ code: "custom", path: ["data_gaps"], message: "Duplicate data gap explanation." });
  }
});

export type Insight = z.infer<typeof insightSchema>;
export type Recommendation = z.infer<typeof recommendationSchema>;
export type DataGapExplanation = z.infer<typeof dataGapExplanationSchema>;
export type AIAnalysisResult = z.infer<typeof aiResponseSchema>;
