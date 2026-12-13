import { describe, expect, it } from "vitest";
import { validateFile } from "./file.validator";

describe("validateFile", () => {
  it.each(["data.csv", "data.CSV", "data.CsV"])("allows %s without MIME metadata", (name) => {
    expect(validateFile(new File(["data"], name))).toEqual([]);
  });

  it.each(["data.xlsx", "data.csv.pdf", "data"])("rejects %s even with CSV MIME metadata", (name) => {
    expect(validateFile(new File(["data"], name, { type: "text/csv" })))
      .toMatchObject([{ code: "INVALID_FILE_TYPE" }]);
  });

  it("reports an empty unsupported file with both errors", () => {
    expect(validateFile(new File([], "data.pdf")).map((e) => e.code))
      .toEqual(["INVALID_FILE_TYPE", "EMPTY_FILE"]);
  });

  it("allows exactly 1 MiB and rejects one byte more", () => {
    const bytes = new Uint8Array(1_048_576);
    expect(validateFile(new File([bytes], "data.csv"))).toEqual([]);
    expect(validateFile(new File([bytes, "x"], "data.csv")))
      .toMatchObject([{ code: "FILE_TOO_LARGE" }]);
  });
});
