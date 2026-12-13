import { describe, expect, it } from "vitest";
import {
  calculateAverage,
  calculatePercentage,
  calculatePercentageChange,
  calculatePercentagePointChange,
  calculateRatio,
} from "./math";

describe.each([
  { name: "calculateRatio", calculate: calculateRatio },
  { name: "calculatePercentage", calculate: calculatePercentage },
  { name: "calculatePercentageChange", calculate: calculatePercentageChange },
  { name: "calculatePercentagePointChange", calculate: calculatePercentagePointChange },
])("$name input safety", ({ calculate }) => {
  it.each([null, NaN, Infinity, -Infinity])("rejects %s in either position", (value) => {
    expect(calculate(value, 10)).toBeNull();
    expect(calculate(10, value)).toBeNull();
  });
});

describe("calculateRatio", () => {
  it("calculates children per teacher", () => {
    expect(calculateRatio(260, 10)).toBe(26);
  });

  it("distinguishes no children from no teachers", () => {
    expect(calculateRatio(0, 10)).toBe(0);
    expect(calculateRatio(260, 0)).toBeNull();
    expect(calculateRatio(0, 0)).toBeNull();
  });

  it("returns null when division overflows", () => {
    expect(calculateRatio(1, Number.MIN_VALUE)).toBeNull();
  });
});

describe("calculatePercentage", () => {
  it("calculates assessment coverage", () => {
    expect(calculatePercentage(195, 260)).toBe(75);
  });

  it("retains precision for session completion", () => {
    expect(calculatePercentage(84, 90)).toBeCloseTo(93.33333333333333, 12);
  });

  it("allows extra sessions above 100%", () => {
    expect(calculatePercentage(100, 90)).toBeCloseTo(111.11111111111111, 12);
  });

  it("distinguishes a zero part from a zero total", () => {
    expect(calculatePercentage(0, 90)).toBe(0);
    expect(calculatePercentage(84, 0)).toBeNull();
  });

  it("guards against overflow when scaling a finite ratio", () => {
    expect(calculatePercentage(Number.MAX_VALUE, 1)).toBeNull();
  });
});

describe("calculatePercentageChange", () => {
  it.each([
    [200, 260, 30],
    [80000, 95000, 18.75],
    [100, 80, -20],
    [100, 100, 0],
    [100, 0, -100],
    [0, 100, null],
    [0, 0, null],
  ])("compares %s to %s", (previous, current, expected) => {
    expect(calculatePercentageChange(previous, current)).toBe(expected);
  });

  it("returns null when the relative change overflows", () => {
    expect(calculatePercentageChange(Number.MIN_VALUE, 100)).toBeNull();
  });
});

describe("calculatePercentagePointChange", () => {
  it("distinguishes attendance points from relative change", () => {
    expect(calculatePercentagePointChange(82, 72)).toBe(-10);
    expect(calculatePercentageChange(82, 72)).toBeCloseTo(-12.1951219512, 9);
  });

  it("compares assessment coverage across reporting periods", () => {
    expect(calculatePercentagePointChange(90, 75)).toBe(-15);
  });

  it("allows a zero baseline and unchanged values", () => {
    expect(calculatePercentagePointChange(0, 50)).toBe(50);
    expect(calculatePercentagePointChange(50, 50)).toBe(0);
  });

  it("returns null when subtraction overflows", () => {
    expect(calculatePercentagePointChange(-Number.MAX_VALUE, Number.MAX_VALUE)).toBeNull();
  });
});

describe("calculateAverage", () => {
  it("skips missing values, counts zero and leaves the input intact", () => {
    const values = Object.freeze([0, null, 10, 20]);
    expect(calculateAverage(values)).toBe(10);
  });

  it("preserves a single available value", () => {
    expect(calculateAverage([null, 12.5])).toBe(12.5);
  });

  it("returns null when no observations are available", () => {
    expect(calculateAverage([])).toBeNull();
    expect(calculateAverage([null, null])).toBeNull();
  });

  it.each([NaN, Infinity, -Infinity])("rejects %s instead of skipping it", (value) => {
    expect(calculateAverage([10, value, 20])).toBeNull();
  });
});
