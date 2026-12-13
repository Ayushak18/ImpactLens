/** Converts a validated YYYY-MM into a month index across calendar years. */
export function getMonthIndex(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return year * 12 + monthNumber - 1;
}
