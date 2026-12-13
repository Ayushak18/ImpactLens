import type { ValidationError } from "./validation.types";

export type CsvRow = {
  rowNumber: number;
  values: string[];
};

export type CsvParseResult =
  | {
      success: true;
      headers: string[];
      rows: CsvRow[];
    }
  | {
      success: false;
      errors: [ValidationError, ...ValidationError[]];
    };
