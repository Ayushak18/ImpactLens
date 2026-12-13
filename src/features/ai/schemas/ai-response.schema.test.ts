import { expect, it } from "vitest";
import { aiResponseSchema, type AIAnalysisResult } from "./ai-response.schema";

function fixture(): AIAnalysisResult {
  return {
    executive_summary: "Attendance declined.",
    insights: [{
      id: "insight_001",
      title: "Lower attendance",
      category: "concern",
      evidence_ids: ["metric_attendance", "alert_declining_attendance", "note_001"],
      interpretation: "Attendance fell by 10 percentage points.",
      limitation: "The cause is unknown.",
    }],
    recommendations: [{
      id: "recommendation_001",
      title: "Check attendance",
      priority: "high",
      related_insight_ids: ["insight_001"],
      action: "Review attendance registers.",
      reason: "Check the reported decline.",
    }],
    data_gaps: [{
      evidence_id: "gap_causation",
      description: "Causes are unknown.",
      impact: "The decline needs investigation.",
    }],
  };
}

it("allows a summary with empty lists when evidence is insufficient", () => {
  const output = aiResponseSchema.parse({
    executive_summary: "  Insufficient evidence.  ", insights: [], recommendations: [], data_gaps: [],
  });
  expect(output.executive_summary).toBe("Insufficient evidence.");
});

it("accepts all approved limits at the boundary", () => {
  const sample = fixture();
  const numbers = [1, 2, 3, 4, 5];
  const references = numbers.map(i => "metric_" + i);
  const insights = numbers.map(i => ({ ...sample.insights[0], id: "i" + i, evidence_ids: references }));
  const result = {
    executive_summary: Array(150).fill("word").join(" \n\t "),
    insights,
    recommendations: numbers.map(i => ({
      ...sample.recommendations[0], id: "r" + i, related_insight_ids: insights.map(item => item.id),
    })),
    data_gaps: numbers.map(i => ({ ...sample.data_gaps[0], evidence_id: "gap_" + i })),
  };
  expect(aiResponseSchema.parse(result)).toEqual(result);
});

it.each(["positive", "concern", "neutral", "insufficient_data"])("allows category %s", category => {
  const sample = fixture();
  expect(aiResponseSchema.safeParse({ ...sample, insights: [{ ...sample.insights[0], category }] }).success).toBe(true);
});

it.each(["high", "medium", "low"])("allows priority %s", priority => {
  const sample = fixture();
  expect(aiResponseSchema.safeParse({
    ...sample, recommendations: [{ ...sample.recommendations[0], priority }],
  }).success).toBe(true);
});

it.each(["insights", "recommendations", "data_gaps"] as const)("rejects a sixth item in %s", key => {
  const sample = fixture();
  const entries = Array.from({ length: 6 }, (_, i) => key === "data_gaps"
    ? { ...sample[key][0], evidence_id: "gap_" + i }
    : { ...sample[key][0], id: i === 0 ? sample[key][0].id : "item_" + i });
  const result = aiResponseSchema.safeParse({ ...sample, [key]: entries });
  expect(result.error?.issues).toContainEqual(expect.objectContaining({ code: "too_big", path: [key] }));
});

it("requires every field and rejects unexpected keys at every level", () => {
  const sample = fixture();
  const checkFields = (target: Record<string, unknown>) => {
    for (const key of Object.keys(target)) {
      const original = target[key];
      delete target[key];
      expect(aiResponseSchema.safeParse(sample).success).toBe(false);
      target[key] = original;
    }
    target.extra = "unexpected";
    expect(aiResponseSchema.safeParse(sample).success).toBe(false);
    delete target.extra;
  };
  checkFields(sample);
  checkFields(sample.insights[0]);
  checkFields(sample.recommendations[0]);
  checkFields(sample.data_gaps[0]);
});

it.each([
  { executive_summary: "word ".repeat(151) },
  { executive_summary: " \n " },
  { executive_summary: 123 },
  { insights: null },
])("rejects invalid top-level fields %#", invalid => {
  expect(aiResponseSchema.safeParse({ ...fixture(), ...invalid }).success).toBe(false);
});

it.each([
  { category: "urgent" },
  { limitation: "  " },
  { evidence_ids: [] },
  { evidence_ids: ["warnings"] },
  { evidence_ids: ["metric_attendance", " metric_attendance "] },
  { evidence_ids: Array.from({ length: 7 }, (_, i) => "note_" + i) },
])("rejects malformed insights %#", invalid => {
  const sample = fixture();
  expect(aiResponseSchema.safeParse({ ...sample, insights: [{ ...sample.insights[0], ...invalid }] }).success).toBe(false);
});

it.each([
  { priority: "critical" },
  { id: "insight_001" },
  { related_insight_ids: [] },
  { related_insight_ids: ["insight_001", "insight_001"] },
  { related_insight_ids: ["insight_unknown"] },
])("rejects malformed or disconnected recommendations %#", invalid => {
  const sample = fixture();
  expect(aiResponseSchema.safeParse({
    ...sample, recommendations: [{ ...sample.recommendations[0], ...invalid }],
  }).success).toBe(false);
});

it("rejects duplicate entries and non-gap references", () => {
  const sample = fixture();
  for (const key of ["insights", "recommendations", "data_gaps"] as const) {
    expect(aiResponseSchema.safeParse({ ...sample, [key]: [...sample[key], ...sample[key]] }).success).toBe(false);
  }
  sample.data_gaps[0].evidence_id = "metric_attendance";
  expect(aiResponseSchema.safeParse(sample).success).toBe(false);
});
