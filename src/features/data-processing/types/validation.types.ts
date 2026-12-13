import type { ProgrammeRecord } from "@/features/programme/schemas/programme-record.schema";

type ValidationIssueDetails = {
  code: string;
  message: string;
  field?: string;
  row?: number;
  month?: string;
};

export type ValidationError = ValidationIssueDetails & {
  severity: "error";
};

export type ValidationWarning = ValidationIssueDetails & {
  severity: "warning";
};

export type ValidationIssue = ValidationError | ValidationWarning;

export type ValidationResult =
  | {
      success: true;
      records: ProgrammeRecord[];
      errors: [];
      warnings: ValidationWarning[];
    }
  | {
      success: false;
      records: [];
      errors: [ValidationError, ...ValidationError[]];
      warnings: ValidationWarning[];
    };
