import { describe, expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { validateHeaders } from "./header.validator";

describe("validateHeaders", () => {
  const headers = Object.keys(sampleRecords[0]);

  it("trims headers while preserving uploaded order", () => {
    const reversed = [...headers].reverse();
    expect(validateHeaders(reversed.map((name) => " " + name + "\t")))
      .toEqual({ success: true, headers: reversed });
  });

  it("collects duplicate, blank, unexpected and missing names together", () => {
    const result = validateHeaders(["month", " month ", " ", "other", ...headers.slice(2)]);
    expect(result).toMatchObject({
      success: false,
      errors: [
        { code: "DUPLICATE_HEADER", field: "month" },
        { code: "EMPTY_HEADER" },
        { code: "UNEXPECTED_HEADER", field: "other" },
        { code: "MISSING_HEADER", field: "enrolled" },
      ],
    });
  });

  it.each(["Month", "__proto__", "constructor"])("rejects unexpected name %s", (name) => {
    expect(validateHeaders([...headers, name])).toMatchObject({
      success: false, errors: [{ code: "UNEXPECTED_HEADER", field: name }],
    });
  });

  it("reports every missing column for an empty header list", () => {
    const result = validateHeaders([]);
    expect(!result.success && result.errors.map((e) => e.field)).toEqual(headers);
  });
});
