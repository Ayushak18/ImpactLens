import { z } from "zod";

const nonNegativeInteger = z.number().int().nonnegative().nullable();
const scoreOrPercentage = z.number().min(0).max(100).nullable();

export const programmeRecordSchema = z.object({
  month: z.string().regex(
    /^\d{4}-(0[1-9]|1[0-2])$/,
    "Expected a valid month in YYYY-MM format",
  ),
  enrolled: nonNegativeInteger,
  attendance: scoreOrPercentage,
  sessions_planned: nonNegativeInteger,
  sessions_conducted: nonNegativeInteger,
  reading_score: scoreOrPercentage,
  assessed: nonNegativeInteger,
  teachers: nonNegativeInteger,
  expenditure: z.number().nonnegative().nullable(),
}).refine(
  ({ enrolled, assessed }) =>
    enrolled === null || assessed === null || assessed <= enrolled,
  {
    message: "Assessed children cannot exceed enrolment",
    path: ["assessed"],
  },
);

export type ProgrammeRecord = z.infer<typeof programmeRecordSchema>;
