import type { FieldObservation } from "@/features/programme/schemas/field-observation.schema";
import type { ProgrammeRecord } from "@/features/programme/schemas/programme-record.schema";
import type { Programme } from "@/features/programme/schemas/programme.schema";

// Fictional data for demonstrations and analytics checks.
export const sampleProgramme: Programme = {
  organisation: "Project Udaan",
  name: "After-school Reading Programme",
  objective: "Improve children's reading abilities",
  beneficiaries: "Children enrolled in learning centres",
};

export const sampleRecords: ProgrammeRecord[] = [
  {
    month: "2026-09",
    enrolled: 200,
    attendance: 82,
    sessions_planned: 90,
    sessions_conducted: 85,
    reading_score: 46,
    assessed: 180,
    teachers: 10,
    expenditure: 80000,
  },
  {
    month: "2026-10",
    enrolled: 230,
    attendance: 78,
    sessions_planned: 90,
    sessions_conducted: 88,
    reading_score: 47,
    assessed: 190,
    teachers: 10,
    expenditure: 85000,
  },
  {
    month: "2026-11",
    enrolled: 260,
    attendance: 72,
    sessions_planned: 90,
    sessions_conducted: 84,
    reading_score: 48,
    assessed: 195,
    teachers: 10,
    expenditure: 95000,
  },
];

export const sampleObservations: FieldObservation[] = [
  {
    id: "note_001",
    date: "2026-11-05",
    text: "Several children have stopped attending regularly because their parents need them at home.",
  },
  {
    id: "note_002",
    date: "2026-11-12",
    text: "Centre B teachers reported difficulty managing larger classes.",
  },
  {
    id: "note_003",
    date: "2026-11-20",
    text: "Some children are struggling to follow the reading material.",
  },
  {
    id: "note_004",
    date: "2026-11-25",
    text: "Teachers requested additional learning materials.",
  },
];
