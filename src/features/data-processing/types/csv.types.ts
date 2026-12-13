import type { ValidationError } from "./validation.types";

export type CsvParseResult =
  | {
      success: true;
      headers: string[];
      rows: string[][];
    }
  | {
      success: false;
      errors: [ValidationError, ...ValidationError[]];
    };
