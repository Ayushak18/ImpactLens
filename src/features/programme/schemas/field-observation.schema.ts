import { z } from "zod";

export const fieldObservationSchema = z.object({
  id: z.string().trim().min(1),
  text: z.string().trim().min(1),
  date: z.iso.date().optional(),
});

export type FieldObservation = z.infer<typeof fieldObservationSchema>;
