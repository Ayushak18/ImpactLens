/** Converts a validated YYYY-MM into a month index across calendar years. */
export function getMonthIndex(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return year * 12 + monthNumber - 1;
}

export function formatMonth(index: number): string {
  const year = String(Math.floor(index / 12)).padStart(4, "0");
  const month = String((index % 12) + 1).padStart(2, "0");
  return `${year}-${month}`;
}
