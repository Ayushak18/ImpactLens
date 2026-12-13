import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv.parser";

describe("parseCsv", () => {
  it.each(["", " \n\t", "\uFEFF"])("rejects empty input %j", (text) => {
    expect(parseCsv(text)).toMatchObject({ success: false, errors: [{ code: "EMPTY_CSV" }] });
  });

  it("requires at least one data row", () => {
    expect(parseCsv("a,b\n\n")).toMatchObject({ success: false, errors: [{ code: "NO_DATA_ROWS" }] });
  });

  it.each(["\n", "\r\n", "\r"])("preserves row numbers and values with %j line endings", (eol) => {
    expect(parseCsv(["\uFEFFmonth,x,x", "", "2026-09,,0", ",,", ""].join(eol))).toEqual({
      success: true,
      headers: ["month", "x", "x"],
      rows: [
        { rowNumber: 3, values: ["2026-09", "", "0"] },
        { rowNumber: 4, values: ["", "", ""] },
      ],
    });
  });

  it("handles commas, escaped quotes and embedded newlines in quoted cells", () => {
    expect(parseCsv('a,b\n"x,y","a""b\nc"\n1,2')).toMatchObject({
      rows: [
        { rowNumber: 2, values: ["x,y", 'a"b\nc'] },
        { rowNumber: 3, values: ["1", "2"] },
      ],
    });
  });

  it.each(['"', '1,"unclosed'])("rejects malformed quotes in %j", (row) => {
    expect(parseCsv("a,b\n" + row)).toMatchObject({
      success: false, errors: [{ code: "MALFORMED_CSV", row: 2 }],
    });
  });

  it.each(["1", "1,2,3"])("reports the source row for mismatched columns in %j", (row) => {
    expect(parseCsv("a,b\n\n" + row)).toMatchObject({
      success: false, errors: [{ code: "COLUMN_COUNT_MISMATCH", row: 3 }],
    });
  });

  it("excludes headers and blank lines from the limit and stops at record 1,001", () => {
    const text = "a,b\n\n" + "1,2\n".repeat(1000);
    const result = parseCsv(text);
    expect(result.success && result.rows.length).toBe(1000);
    expect(parseCsv(text + '1,2\n"')).toMatchObject({
      success: false, errors: [{ code: "TOO_MANY_RECORDS", row: 1003 }],
    });
  });
});
