import { getMonthIndex } from "@/features/programme/reporting-month";
import type { Metric } from "./metric-display";

export function chartHistory(history: Metric["history"]) {
  const points: { index: number; value: number | null; reported: boolean }[] = [];
  for (const { month, value } of history) {
    const index = getMonthIndex(month);
    const previous = points.at(-1);
    // A numeric calendar axis preserves elapsed time. One break is enough
    // even for a long gap between two uploaded reports.
    if (previous && index > previous.index + 1) {
      points.push({ index: previous.index + 1, value: null, reported: false });
    }
    points.push({ index, value, reported: true });
  }
  return points;
}

export function chartMonth(index: number) {
  const year = Math.floor(index / 12);
  const month = String(index % 12 + 1).padStart(2, "0");
  return String(year).padStart(4, "0") + "-" + month;
}
