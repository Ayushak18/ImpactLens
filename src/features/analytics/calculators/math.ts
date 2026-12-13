function finiteOrNull(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

export function calculateRatio(
  numerator: number | null,
  denominator: number | null,
): number | null {
  if (
    numerator === null ||
    denominator === null ||
    denominator === 0 ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator)
  ) {
    return null;
  }

  return finiteOrNull(numerator / denominator);
}

export function calculatePercentage(
  part: number | null,
  total: number | null,
): number | null {
  const ratio = calculateRatio(part, total);
  return ratio === null ? null : finiteOrNull(ratio * 100);
}

export function calculatePercentageChange(
  previous: number | null,
  current: number | null,
): number | null {
  if (previous === null || current === null) return null;
  return calculatePercentage(current - previous, previous);
}

// Inputs are already percentages, e.g. 82 and 72 give -10 percentage points.
export function calculatePercentagePointChange(
  previous: number | null,
  current: number | null,
): number | null {
  if (previous === null || current === null) return null;
  return finiteOrNull(current - previous);
}

/** Arithmetic mean of available observations, with equal weight per value. */
export function calculateAverage(
  values: readonly (number | null)[],
): number | null {
  let sum = 0;
  let count = 0;

  for (const value of values) {
    if (value === null) continue;
    if (!Number.isFinite(value)) return null;
    sum += value;
    count++;
  }

  return calculateRatio(sum, count);
}
