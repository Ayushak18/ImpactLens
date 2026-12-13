import Papa from "papaparse";

import { MAX_RECORDS } from "../limits";
import type { CsvParseResult, CsvRow } from "../types/csv.types";
import type { ValidationError } from "../types/validation.types";

export { MAX_RECORDS } from "../limits";

export function parseCsv(csvText: string): CsvParseResult {
  if (!csvText.trim()) {
    return {
      success: false,
      errors: [
        {
          severity: "error",
          code: "EMPTY_CSV",
          message: "The CSV file contains no data.",
        },
      ],
    };
  }

  let headers: string[] | undefined;
  const rows: CsvRow[] = [];
  let error: ValidationError | undefined;
  // Count logical CSV rows, including the header and blank lines.
  let row = 0;

  Papa.parse<string[]>(csvText, {
    header: false,
    delimiter: ",",
    dynamicTyping: false,
    step({ data, errors }, parser) {
      row++;
      if (errors.length) {
        error = {
          severity: "error",
          code: "MALFORMED_CSV",
          message: "Check the CSV formatting and quotation marks.",
          row,
        };
      } else if (data.length === 1 && data[0] === "") {
        // Check parse errors before skipping empty lines. Preserve rows like ",,".
        return;
      } else if (!headers) {
        headers = data;
        return;
      } else if (rows.length >= MAX_RECORDS) {
        error = {
          severity: "error",
          code: "TOO_MANY_RECORDS",
          message: `The CSV file exceeds the limit of ${MAX_RECORDS} data records.`,
          row,
        };
      } else if (data.length !== headers.length) {
        error = {
          severity: "error",
          code: "COLUMN_COUNT_MISMATCH",
          message: `Expected ${headers.length} columns but found ${data.length}.`,
          row,
        };
      } else {
        rows.push({ rowNumber: row, values: data });
        return;
      }

      parser.abort();
    },
  });

  if (error) return { success: false, errors: [error] };
  if (!headers || rows.length === 0) {
    return {
      success: false,
      errors: [
        {
          severity: "error",
          code: "NO_DATA_ROWS",
          message: "Include at least one data row after the CSV header.",
        },
      ],
    };
  }

  return { success: true, headers, rows };
}
