import { describe, expect, it } from "vitest";
import { detectTrend } from "./trend.detector";

describe("detectTrend", () => {
  it.each([
    { values: [], expected: "insufficient_data" },
    { values: [10], expected: "insufficient_data" },
    { values: [10, 20], expected: "insufficient_data" },
    { values: [0, 0, 0], expected: "stable" },
    { values: [0, 0, 1], expected: "increasing" },
    { values: [5, 3, 3], expected: "decreasing" },
    { values: [2, 4, 2], expected: "fluctuating" },
    { values: [2, 1, 4], expected: "fluctuating" },
    { values: [null, 1, 2], expected: "insufficient_data" },
    { values: [0, null, 1], expected: "insufficient_data" },
    { values: [1, 3, 2, null], expected: "insufficient_data" },
  ])("classifies $values as $expected", ({ values, expected }) => {
    const months = ["2026-11", "2026-12", "2027-01", "2027-02"];
    expect(detectTrend(values.map((value, i) => ({ value, month: months[i] })))).toBe(expected);
  });

  it("does not bridge a calendar gap despite three available values", () => {
    expect(detectTrend([
      { month: "2026-09", value: 2 },
      { month: "2026-11", value: 3 },
      { month: "2026-12", value: 4 },
    ])).toBe("insufficient_data");
  });
});
