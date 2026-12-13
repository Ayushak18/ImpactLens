import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { validateRecord } from "./record.validator";

describe("validateRecord", () => {
  const sample = sampleRecords[0];

  it.each(["2026-00", "2026-13", "2026-9", "09-2026", ""])("rejects month %j", (month) => {
    expect(validateRecord({ ...sample, month }, 3)).toMatchObject({
      success: false, records: [], errors: [{ code: "INVALID_MONTH", field: "month", row: 3 }],
    });
  });

  it.each([
    "enrolled", "attendance", "sessions_planned", "sessions_conducted",
    "reading_score", "assessed", "teachers", "expenditure",
  ])("distinguishes missing and negative %s", (field) => {
    expect(validateRecord({ ...sample, [field]: null }, 4)).toMatchObject({
      success: true,
      warnings: [{ severity: "warning", code: "MISSING_" + field.toUpperCase(), field, row: 4 }],
    });
    expect(validateRecord({ ...sample, [field]: -1 }, 4)).toMatchObject({
      success: false, records: [], warnings: [],
      errors: [{ severity: "error", field, row: 4, month: sample.month }],
    });
  });

  it.each(["enrolled", "sessions_planned", "sessions_conducted", "assessed", "teachers"])(
    "rejects fractional counts for %s", (field) => {
      expect(validateRecord({ ...sample, [field]: 2.5 }, 2)).toMatchObject({
        success: false, errors: [{ field }], warnings: [],
      });
    },
  );

  it.each([0, 82.5, 100])("allows attendance and reading scores of %s", (value) => {
    const record = { ...sample, attendance: value, reading_score: value, assessed: sample.enrolled };
    expect(validateRecord(record, 2)).toEqual({
      success: true, records: [record], errors: [], warnings: [],
    });
  });

  it("keeps independent warnings when multiple fields exceed their limits", () => {
    const result = validateRecord({ ...sample, attendance: 101, reading_score: 100.1, teachers: 0 }, 5);
    expect(result).toMatchObject({
      success: false, records: [],
      errors: [{ code: "INVALID_ATTENDANCE" }, { code: "INVALID_READING_SCORE" }],
      warnings: [{ code: "ZERO_TEACHERS", row: 5 }],
    });
  });

  it("rejects assessments above enrolment", () => {
    expect(validateRecord({ ...sample, enrolled: 0, assessed: 1 }, 3)).toMatchObject({
      success: false, errors: [{ code: "ASSESSED_EXCEEDS_ENROLMENT", field: "assessed" }],
    });
  });

  it("allows additional sessions and zero teachers with warnings", () => {
    const record = { ...sample, sessions_planned: 0, teachers: 0 };
    expect(validateRecord(record, 6)).toMatchObject({
      success: true, records: [record], errors: [],
      warnings: [{ code: "ZERO_TEACHERS" }, { code: "EXTRA_SESSIONS" }],
    });
  });
});
