import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { validateProgrammeFile } from "./validation.service";

const template = readFileSync("public/templates/programme-template.csv", "utf8");
const [header, sep, oct, nov] = template.trimEnd().split(/\r?\n/);

function validateRows(...rows: string[]) {
  return validateProgrammeFile(new File([[header, ...rows].join("\n")], "report.csv"));
}

describe("validateProgrammeFile", () => {
  it("returns the exact sample records from the downloadable template", async () => {
    const result = await validateProgrammeFile(new File([template], "sample.CSV"));
    expect(result).toEqual({ success: true, records: sampleRecords, errors: [], warnings: [] });
  });

  it("maps reordered columns and sorts uploaded months", async () => {
    const reversed = [header, nov, oct, sep]
      .map((line) => line.split(",").reverse().join(","))
      .join("\r\n");
    const result = await validateProgrammeFile(new File([reversed], "report.csv"));
    expect(result.records).toEqual(sampleRecords);
  });

  it("rejects an unsupported file before reading its contents", async () => {
    const file = new File([], "data.xlsx");
    const read = vi.spyOn(file, "text");
    const result = await validateProgrammeFile(file);
    expect(read).not.toHaveBeenCalled();
    expect(result.errors.map((e) => e.code)).toEqual(["INVALID_FILE_TYPE", "EMPTY_FILE"]);
  });

  it("reports read failures without leaking exception details", async () => {
    const file = new File([template], "data.csv");
    vi.spyOn(file, "text").mockRejectedValue(new Error("internal details"));
    const result = await validateProgrammeFile(file);
    expect(result).toMatchObject({ success: false, records: [], errors: [{ code: "FILE_READ_ERROR" }] });
    expect(JSON.stringify(result)).not.toContain("internal details");
  });

  it.each([
    ['a,b\n"value', "MALFORMED_CSV"],
    ["month,enrolled\n2026-01,1", "MISSING_HEADER"],
    [header + "\n1", "COLUMN_COUNT_MISMATCH"],
    [header + "\n" + (sep + "\n").repeat(1001), "TOO_MANY_RECORDS"],
  ])("blocks structural errors before record validation ($1)", async (data, code) => {
    const result = await validateProgrammeFile(new File([data], "data.csv"));
    expect(result).toMatchObject({
      success: false, records: [], warnings: [],
      errors: expect.arrayContaining([expect.objectContaining({ code })]),
    });
  });

  it("retains original rows across blanks and skips gap detection on invalid input", async () => {
    const result = await validateRows(
      sep, "", oct.replace(",78,", ",101,"), nov.replace(",72,", ",abc,"),
    );
    expect(result).toMatchObject({
      success: false, records: [], warnings: [],
      errors: [
        { code: "INVALID_ATTENDANCE", row: 4, field: "attendance" },
        { code: "INVALID_NUMBER", row: 5, field: "attendance" },
      ],
    });
  });

  it("preserves warnings on valid rows when a different row fails", async () => {
    const result = await validateRows(sep.replace(",82,", ",,"), oct.replace(",78,", ",bad,"), nov);
    expect(result).toMatchObject({
      success: false, records: [], errors: [{ code: "INVALID_NUMBER", row: 3 }],
      warnings: [{ code: "MISSING_ATTENDANCE", row: 2 }],
    });
  });

  it("combines record and dataset warnings while distinguishing zero and null", async () => {
    const result = await validateRows(nov.replace(",72,", ",,"), sep.replace(",82,", ",0,"));
    expect(result).toMatchObject({
      success: true, errors: [],
      records: [{ attendance: 0 }, { attendance: null }],
      warnings: [
        { code: "MISSING_ATTENDANCE", row: 2, month: "2026-11" },
        { code: "MISSING_REPORTING_PERIOD", month: "2026-10" },
      ],
    });
  });

  it("retains record warnings when duplicate months block the dataset", async () => {
    const result = await validateRows(sep, oct, oct.replace(",10,", ",0,"));
    expect(result).toMatchObject({
      success: false, records: [], errors: [{ code: "DUPLICATE_MONTH" }],
      warnings: [{ code: "ZERO_TEACHERS", row: 4 }],
    });
  });
});
