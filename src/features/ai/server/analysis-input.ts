import "server-only";
import { z } from "zod";
import { buildEvidenceLookup, metricKeys } from "@/features/analytics/evidence";
import { analyzeProgramme } from "@/features/analytics/services/analyze-programme";
import type { AnalyticalSummary } from "@/features/analytics/types/analytics.types";
import { MAX_RECORDS } from "@/features/data-processing/limits";
import {
  fieldObservationSchema,
  MAX_OBSERVATION_CHARACTERS,
} from "@/features/programme/schemas/field-observation.schema";
import { programmeSchema } from "@/features/programme/schemas/programme.schema";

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
  period: z.object({ start: month, end: month }),
  months: z.array(month).min(1).max(MAX_RECORDS),
  totalExpenditure: z.number().nullable(),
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
  })).length(metricKeys.length),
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

const notesSchema = z.string().max(MAX_OBSERVATION_CHARACTERS).default("");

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
  // Reuse server validation, sorting and calculations. Ignore supplied summaries.
  const analysis = analyzeProgramme(request);
  if (!analysis.success) return analysis;

  const notes = notesSchema.safeParse(
    typeof request === "object" && request && "fieldObservations" in request
      ? request.fieldObservations : undefined,
  );
  if (!notes.success) {
    return {
      success: false as const,
      errors: [{
        severity: "error" as const,
        code: "INVALID_OBSERVATIONS",
        field: "fieldObservations",
        message: `Use plain text up to ${MAX_OBSERVATION_CHARACTERS} characters.`,
      }],
    };
  }

  const { programme, summary } = analysis;
  const input = aiInputSchema.parse({
    programme,
    period: summary.period,
    months: summary.metrics[0].history.map(point => point.month),
    totalExpenditure: summary.totalExpenditure,
    currency: "INR",
    metrics: summary.metrics.map(({ history, ...metric }) => ({
      ...metric,
      valuesByMonth: history.map(point => point.value),
    })),
    alerts: summary.alerts,
    dataGaps: summary.dataGaps,
    warnings: groupWarnings(summary.warnings),
    fieldObservations: parseNotes(notes.data),
  });

  // Only input is for the model. Keep full sources for reference validation.
  const evidence = buildEvidenceLookup(summary, input.fieldObservations);
  return { success: true as const, input, evidence };
}

export type PreparedAnalysis = Extract<ReturnType<typeof prepareAIInput>, { success: true }>;
