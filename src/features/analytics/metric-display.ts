import { metricDefinitions } from "./evidence";
import type { DashboardSummary } from "./request-analysis";

export type Metric = DashboardSummary["metrics"][number];

export function displayValue(value: number | null, unit: Metric["unit"]) {
  if (value === null) return "Unavailable";
  const number = value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (unit === "currency") return "₹" + number;
  return unit === "percent" ? number + "%" : number;
}

type Comparison = Pick<Metric, "id" | "initial" | "current" | "change" | "changeUnit">;
type Tone = "neutral" | "positive" | "negative" | "attention";

function changeTone(id: string, increase: boolean): Tone {
  const { teachers, expenditure, childrenPerTeacher } = metricDefinitions;
  if (id === expenditure.id || id === teachers.id) return "neutral";
  if (id === childrenPerTeacher.id) return increase ? "attention" : "neutral";
  return increase ? "positive" : "negative";
}

export function comparisonLabel(metric: Comparison, singleMonth: boolean) {
  const { id, initial, current, change, changeUnit } = metric;
  const neutral = (text: string) => ({ text, tone: "neutral" as const });
  if (singleMonth) return neutral("One month only");
  if (initial === null || current === null) return neutral("Comparison unavailable");
  if (change === null) {
    return neutral(initial === 0 && changeUnit === "percent" ? "Zero baseline" : "Comparison unavailable");
  }
  if (change === 0) return neutral("No change");

  const magnitude = Math.abs(change);
  const amount = magnitude < 0.01 ? "<0.01" : magnitude.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const suffix = {
    percent: "%",
    percentage_points: " pp",
    points: magnitude === 1 ? " point" : " points",
    absolute: "",
  }[changeUnit];
  return { text: amount + suffix, tone: changeTone(id, change > 0), direction: change > 0 ? "Up" : "Down" };
}

export function monthLabel(month: string) {
  return new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", {
    month: "short", year: "numeric", timeZone: "UTC",
  });
}
