import { z } from "zod";

export const programmeSchema = z.object({
  organisation: z.string().trim().min(1),
  name: z.string().trim().min(1),
  objective: z.string().trim().min(1),
  beneficiaries: z.string().trim().min(1),
});

export type Programme = z.infer<typeof programmeSchema>;
