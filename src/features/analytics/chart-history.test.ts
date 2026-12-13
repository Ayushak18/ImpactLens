import { formatMonth } from "@/features/programme/reporting-month";
import { expect, it } from "vitest";
import { chartHistory } from "./chart-history";

it("keeps a reported zero and an unavailable value distinct across years", () => {
  const points = chartHistory([
    { month: "2025-12", value: 0 },
    { month: "2026-01", value: null },
    { month: "2026-02", value: 4 },
  ]);
  expect(points.map(point => point.value)).toEqual([0, null, 4]);
  expect(points.every(point => point.reported)).toBe(true);
  expect(points.map(point => formatMonth(point.index))).toEqual(["2025-12", "2026-01", "2026-02"]);
});

it("breaks the line for an absent month without inventing a report", () => {
  const points = chartHistory([
    { month: "2025-11", value: 4 },
    { month: "2026-01", value: 6 },
  ]);
  expect(points).toHaveLength(3);
  expect(points[1]).toMatchObject({ value: null, reported: false });
  expect(formatMonth(points[1].index)).toBe("2025-12");
});

it("keeps calendar spacing across a long gap without allocating each month", () => {
  const points = chartHistory([
    { month: "2000-01", value: 3 },
    { month: "2025-01", value: 5 },
  ]);
  expect(points).toHaveLength(3);
  expect(points[2].index - points[0].index).toBe(300);
});

it("does not add a second point to a single report", () => {
  expect(chartHistory([{ month: "2026-01", value: 0 }])).toHaveLength(1);
  expect(chartHistory([])).toEqual([]);
});
