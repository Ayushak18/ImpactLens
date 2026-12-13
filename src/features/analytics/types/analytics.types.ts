import type { ValidationWarning } from "@/features/data-processing/types/validation.types";
import type { FieldObservation } from "@/features/programme/schemas/field-observation.schema";

export type MetricUnit = "count" | "percent" | "score" | "ratio" | "currency";

export type ChangeUnit = "percent" | "percentage_points" | "points" | "absolute";

export type HistoricalValue = {
  month: string;
  value: number | null;
};

export type Trend =
  | "increasing"
  | "decreasing"
  | "stable"
  | "fluctuating"
  | "insufficient_data";

export type Metric = {
  id: string;
  name: string;
  initial: number | null;
  current: number | null;
  change: number | null;
  changeUnit: ChangeUnit;
  unit: MetricUnit;
  trend: Trend;
  history: HistoricalValue[];
};

export type MetricComparison = Pick<
  Metric,
  "initial" | "current" | "change" | "changeUnit" | "unit"
>;

export type ProgrammeMetrics = {
  enrolment: MetricComparison;
  attendance: MetricComparison;
  readingScore: MetricComparison;
  teachers: MetricComparison;
  childrenPerTeacher: MetricComparison;
  assessmentCoverage: MetricComparison;
  sessionCompletionRate: MetricComparison;
  expenditure: MetricComparison;
  totalExpenditure: number | null;
};

export type DataGap = {
  category: "missing_data" | "unavailable_calculation" | "limited_evidence" | "model_limitation";
  id: string;
  title: string;
  description: string;
  relatedMetricIds: string[];
};

export type Alert = {
  id: string;
  title: string;
  description: string;
  relatedMetricIds: string[];
};

export type Evidence =
  | { type: "metric"; data: Metric }
  | { type: "observation"; data: FieldObservation }
  | { type: "data_gap"; data: DataGap }
  | { type: "alert"; data: Alert };

export type AnalyticalSummary = {
  period: { start: string; end: string };
  recordCount: number;
  totalExpenditure: number | null;
  metrics: Metric[];
  alerts: Alert[];
  dataGaps: DataGap[];
  warnings: ValidationWarning[];
};

export type HistoricalMetricKey = Exclude<keyof ProgrammeMetrics, "totalExpenditure">;
export type HistoricalTimeSeries = Record<HistoricalMetricKey, HistoricalValue[]>;
