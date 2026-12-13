import { describe, expect, it } from "vitest";
import { normaliseNumber, normaliseRecord } from "./record.normalizer";

describe("normaliseNumber", () => {
  it("preserves a missing value as null", () => {
    const result = normaliseNumber("");

    expect(result).toEqual({ success: true, value: null });
  });

  it("preserves a recorded zero", () => {
    expect(normaliseNumber("0")).toEqual({ success: true, value: 0 });
  });

  it.each([
    ["   ", null],
    ["200", 200],
    [" 82.5 ", 82.5],
    ["-5", -5],
  ])("converts %j to %s", (input, value) => {
    expect(normaliseNumber(input)).toEqual({ success: true, value });
  });

  it.each(["82abc", "82%", "1,000", "1e3", "0x10", "Infinity", "NaN"])(
    "rejects unsupported input %j",
    (input) => {
      expect(normaliseNumber(input).success).toBe(false);
    },
  );

  it("rejects overflow instead of returning infinity", () => {
    expect(normaliseNumber("9".repeat(400)).success).toBe(false);
  });

  it("rejects underflow instead of reporting a false zero", () => {
    const tinyValue = "0." + "0".repeat(400) + "1";
    expect(normaliseNumber(tinyValue).success).toBe(false);
  });
});

describe("normaliseRecord", () => {
  const headers = [
    "attendance", "month", "enrolled", "teachers", "assessed",
    "reading_score", "sessions_planned", "sessions_conducted", "expenditure",
  ] as const;
  const row = [" ", " 2026-09 ", "200", "0", "180", "46.5", "90", "85", "80000"];

  it("maps reordered headers, trims the month and distinguishes blanks from zero", () => {
    expect(normaliseRecord(headers, row, 4)).toEqual({
      success: true,
      record: {
        month: "2026-09", attendance: null, enrolled: 200, teachers: 0,
        assessed: 180, reading_score: 46.5, sessions_planned: 90,
        sessions_conducted: 85, expenditure: 80000,
      },
    });
  });

  it("reports all invalid numbers with their fields and source row", () => {
    const values = ["82%", row[1], "200 children", ...row.slice(3)];
    expect(normaliseRecord(headers, values, 7)).toMatchObject({
      success: false,
      errors: [
        { code: "INVALID_NUMBER", row: 7, field: "attendance" },
        { code: "INVALID_NUMBER", row: 7, field: "enrolled" },
      ],
    });
  });

  it("rejects a short row instead of inventing a missing value", () => {
    expect(normaliseRecord(headers, row.slice(1), 2)).toMatchObject({
      success: false, errors: [{ code: "COLUMN_COUNT_MISMATCH", row: 2 }],
    });
  });

  it("rejects an incomplete field mapping", () => {
    expect(normaliseRecord(headers.slice(1), row.slice(1), 2)).toMatchObject({
      success: false, errors: [{ code: "MISSING_HEADER" }],
    });
  });
});
