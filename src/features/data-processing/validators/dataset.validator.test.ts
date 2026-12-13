import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { validateDataset } from "./dataset.validator";

describe("validateDataset", () => {
  const [sep, oct, nov] = sampleRecords;

  it("rejects an empty dataset", () => {
    expect(validateDataset([])).toMatchObject({
      success: false, records: [], errors: [{ code: "EMPTY_DATASET" }],
    });
  });

  it("sorts a copy without changing input order", () => {
    const input = Object.freeze([nov, sep, oct]);
    expect(validateDataset(input)).toEqual({
      success: true, records: sampleRecords, warnings: [], errors: [],
    });
    expect(input).toEqual([nov, sep, oct]);
  });

  it("allows a single month with a history warning", () => {
    expect(validateDataset([sep])).toMatchObject({
      success: true, records: [sep], warnings: [{ code: "INSUFFICIENT_HISTORY" }],
    });
  });

  it("counts distinct months even when identical records repeat", () => {
    expect(validateDataset([sep, sep, sep])).toMatchObject({
      success: false, records: [], errors: [{ code: "DUPLICATE_MONTH", month: sep.month }],
      warnings: [{ code: "INSUFFICIENT_HISTORY" }],
    });
  });

  it("keeps gap warnings when conflicting records block analysis", () => {
    expect(validateDataset([nov, sep, { ...nov, teachers: 20 }])).toMatchObject({
      success: false, records: [], errors: [{ code: "DUPLICATE_MONTH", month: nov.month }],
      warnings: [{ code: "MISSING_REPORTING_PERIOD", month: oct.month }],
    });
  });

  it("recognises consecutive months across years", () => {
    const dec = { ...nov, month: "2026-12" };
    const jan = { ...nov, month: "2027-01" };
    expect(validateDataset([jan, dec])).toEqual({
      success: true, records: [dec, jan], warnings: [], errors: [],
    });
  });

  it("reports one warning per gap without fabricating rows", () => {
    const records = [sep, nov, { ...nov, month: "2027-02" }];
    expect(validateDataset(records)).toMatchObject({
      success: true, records,
      warnings: [
        { code: "MISSING_REPORTING_PERIOD", month: "2026-10" },
        { code: "MISSING_REPORTING_PERIOD", month: "2026-12", message: expect.stringContaining("2027-01") },
      ],
    });
  });
});
