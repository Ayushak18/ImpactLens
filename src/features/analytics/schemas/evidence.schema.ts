import { z } from "zod";
import { fieldObservationSchema } from "@/features/programme/schemas/field-observation.schema";

export const reportingMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const metricSchema = z.object({
  id: z.string().startsWith("metric_"),
  name: z.string().min(1),
  unit: z.enum(["count", "percent", "score", "ratio", "currency"]),
  history: z.array(z.object({ month: reportingMonthSchema, value: z.number().nullable() })).min(1),
  initial: z.number().nullable(),
  current: z.number().nullable(),
  change: z.number().nullable(),
  changeUnit: z.enum(["percent", "percentage_points", "points", "absolute"]),
  trend: z.enum(["increasing", "decreasing", "stable", "fluctuating", "insufficient_data"]),
});

export const alertSchema = z.object({
  id: z.string().startsWith("alert_"),
  title: z.string().min(1),
  description: z.string().min(1),
  relatedMetricIds: z.array(z.string()),
});

export const dataGapSchema = alertSchema.extend({
  id: z.string().startsWith("gap_"),
  category: z.enum(["missing_data", "unavailable_calculation", "limited_evidence", "model_limitation"]),
});

export const evidenceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("metric"), data: metricSchema }),
  z.object({ type: z.literal("alert"), data: alertSchema }),
  z.object({ type: z.literal("data_gap"), data: dataGapSchema }),
  z.object({
    type: z.literal("observation"),
    data: fieldObservationSchema.extend({ id: z.string().startsWith("note_") }),
  }),
]);
