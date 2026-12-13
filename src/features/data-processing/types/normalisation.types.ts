import type { ProgrammeRecord } from "../../programme/schemas/programme-record.schema";
import type { ValidationError } from "./validation.types";

export type NumberNormalisationResult =
  | { success: true; value: number | null }
  | { success: false; message: string };

// Values have been converted, but business rules have not yet been checked.
export type NormalisedRecord = {
  [Key in keyof ProgrammeRecord]: Key extends "month" ? string : number | null;
};

export type RecordNormalisationResult =
  | { success: true; record: NormalisedRecord }
  | { success: false; errors: [ValidationError, ...ValidationError[]] };
