import "server-only";
import { z } from "zod";
import { detectTrend } from "@/features/analytics/detectors/trend.detector";
import { buildEvidenceLookup, metricDefinitions, metricKeys } from "@/features/analytics/evidence";
import { analyzeValidatedProgramme, invalidAnalysisInput } from "@/features/analytics/services/analyze-programme";
import type { AnalyticalSummary, Metric } from "@/features/analytics/types/analytics.types";
import { MAX_RECORDS } from "@/features/data-processing/limits";
import { fieldObservationSchema } from "@/features/programme/schemas/field-observation.schema";
import { programmeSchema } from "@/features/programme/schemas/programme.schema";
import { insightsRequestSchema } from "../schemas/insights-api";

const assessedId = "metric_children_assessed";
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const text = z.string().trim().min(1);
const finding = z.object({
  id: text,
  title: text,
  description: text,
  relatedMetricIds: z.array(text),
});

// Each metric's values follow the same ordered list of reported months.
// Missing reports remain gaps in the calendar. Missing cells stay null.
export const aiInputSchema = z.object({
  programme: programmeSchema,
  period: z.object({ start: month, end: month, totalExpenditureINR: z.number().nonnegative().nullable() }),
  months: z.array(month).min(1).max(MAX_RECORDS),
  currency: z.literal("INR"),
  metrics: z.array(z.object({
    id: text,
    name: text,
    unit: z.enum(["count", "percent", "score", "ratio", "currency"]),
    initial: z.number().nullable(),
    current: z.number().nullable(),
    change: z.number().nullable(),
    changeUnit: z.enum(["percent", "percentage_points", "points", "absolute"]),
    trend: z.enum(["increasing", "decreasing", "stable", "fluctuating", "insufficient_data"]),
    valuesByMonth: z.array(z.number().nullable()),
  })).length(metricKeys.length + 1).refine(metrics => {
    const ids = new Set(metrics.map(metric => metric.id));
    return ids.has(assessedId) && metricKeys.every(key => ids.has(metricDefinitions[key].id));
  }, "Include each dashboard metric and the assessed count exactly once."),
  alerts: z.array(finding),
  dataGaps: z.array(finding.extend({
    category: z.enum(["missing_data", "unavailable_calculation", "limited_evidence", "model_limitation"]),
  })),
  warnings: z.array(z.object({ code: text, message: text, months: z.array(month) })),
  fieldObservations: z.array(fieldObservationSchema),
}).refine(({ metrics, months, period }) =>
  period.start === months[0] && period.end === months.at(-1) &&
  months.every((value, i) => i === 0 || value > months[i - 1]) &&
  metrics.every(metric => metric.valuesByMonth.length === months.length),
  "Metric histories must align with the reporting period.",
);

export type AIInput = z.infer<typeof aiInputSchema>;

function parseNotes(notes: string) {
  return notes.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/)
    .map(note => note.trim()).filter(Boolean).map((note, index) => {
      // Preserve the dated format used by the sample textarea.
      const match = /^(\d{4}-\d{2}-\d{2}) — ([\s\S]+)$/.exec(note);
      const id = "note_" + String(index + 1).padStart(3, "0");
      if (match && z.iso.date().safeParse(match[1]).success) {
        return { id, date: match[1], text: match[2] };
      }
      return { id, text: note };
    });
}

function groupWarnings(warnings: AnalyticalSummary["warnings"]) {
  const grouped = new Map<string, AIInput["warnings"][number]>();
  for (const { code, message, month } of warnings) {
    const key = JSON.stringify([code, message]);
    const group = grouped.get(key) ?? { code, message, months: [] };
    if (month) group.months.push(month);
    grouped.set(key, group);
  }
  return Array.from(grouped.values(), group => ({ ...group, months: group.months.sort() }));
}

export function prepareAIInput(request: unknown) {
  const parsed = insightsRequestSchema.safeParse(request);
  if (!parsed.success) {
    const failure = invalidAnalysisInput(parsed.error);
    for (const error of failure.errors) {
      if (error.field === "fieldObservations") error.code = "INVALID_OBSERVATIONS";
    }
    return failure;
  }

  const analysis = analyzeValidatedProgramme(parsed.data);
  if (!analysis.success) return analysis;

  const { programme, summary } = analysis;
  // Use the validated summary's month order even when the upload was unsorted.
  const months = summary.metrics[0].history.map(point => point.month);
  const counts = new Map(parsed.data.records.map(row => [row.month, row.assessed]));
  const history = months.map(month => ({ month, value: counts.get(month) ?? null }));
  const initial = history[0].value;
  const current = history[history.length - 1].value;
  const assessed: Metric = {
    id: assessedId,
    name: "Children assessed",
    unit: "count",
    history,
    initial,
    current,
    change: history.length > 1 && initial !== null && current !== null ? current - initial : null,
    changeUnit: "absolute",
    trend: detectTrend(history),
  };

  // Keep the model and its citation lookup identical without changing the dashboard.
  const metrics = summary.metrics.map(metric => metric.id === metricDefinitions.expenditure.id
    ? { ...metric, name: "Monthly expenditure" }
    : metric);
  metrics.push(assessed);
  const input = aiInputSchema.parse({
    programme,
    period: { ...summary.period, totalExpenditureINR: summary.totalExpenditure },
    months,
    currency: "INR",
    metrics: metrics.map(({ history, ...metric }) => ({
      ...metric,
      valuesByMonth: history.map(point => point.value),
    })),
    alerts: summary.alerts,
    dataGaps: summary.dataGaps,
    warnings: groupWarnings(summary.warnings),
    fieldObservations: parseNotes(parsed.data.fieldObservations),
  });

  // Only input is for the model. Keep full sources for reference validation.
  const evidence = buildEvidenceLookup({ ...summary, metrics }, input.fieldObservations);
  return { success: true as const, input, evidence };
}

export type PreparedAnalysis = Extract<ReturnType<typeof prepareAIInput>, { success: true }>;
