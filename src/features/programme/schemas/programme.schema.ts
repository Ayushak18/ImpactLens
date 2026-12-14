import { z } from "zod";

export const programmeFieldLimits = {
  organisation: 150,
  name: 150,
  objective: 500,
  beneficiaries: 500,
} as const;

// Count the original input just as HTML maxLength does, then trim for storage.
function programmeText(limit: number) {
  return z.string().max(limit, `Use at most ${limit} characters.`).trim().min(1);
}

export const programmeSchema = z.object({
  organisation: programmeText(programmeFieldLimits.organisation),
  name: programmeText(programmeFieldLimits.name),
  objective: programmeText(programmeFieldLimits.objective),
  beneficiaries: programmeText(programmeFieldLimits.beneficiaries),
});

export type Programme = z.infer<typeof programmeSchema>;
