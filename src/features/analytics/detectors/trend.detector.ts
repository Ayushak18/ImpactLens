import { getMonthIndex } from "../../programme/reporting-month";
import type { HistoricalValue, Trend } from "../types/analytics.types";

export const MIN_TREND_MONTHS = 3;

/** Classify the full reporting period only when every month is observed. */
export function detectTrend(history: readonly HistoricalValue[]): Trend {
  if (history.length < MIN_TREND_MONTHS) return "insufficient_data";

  let rising = false;
  let falling = false;
  for (let i = 1; i < history.length; i++) {
    const previous = history[i - 1];
    const current = history[i];
    if (
      previous.value === null || current.value === null ||
      !Number.isFinite(previous.value) || !Number.isFinite(current.value) ||
      getMonthIndex(current.month) - getMonthIndex(previous.month) !== 1
    ) {
      return "insufficient_data";
    }
    if (current.value > previous.value) rising = true;
    if (current.value < previous.value) falling = true;
  }

  if (rising && falling) return "fluctuating";
  if (rising) return "increasing";
  if (falling) return "decreasing";
  return "stable";
}
