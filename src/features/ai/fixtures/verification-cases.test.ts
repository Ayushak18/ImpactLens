import { expect, it, vi } from "vitest";
import { sampleObservations } from "@/data/sample-programme";
import { prepareAIInput } from "../server/analysis-input";
import { verificationCases } from "./verification-cases";

vi.mock("server-only", () => ({}));

const [complete, noNotes, incomplete, conflict, command] = verificationCases;

it.each([
  { ...complete, missing: false, notes: sampleObservations },
  { ...noNotes, missing: false, notes: [] },
  { ...incomplete, missing: true, notes: sampleObservations },
  { ...conflict, missing: false, notes: [{ id: "note_001", text: conflict.request.fieldObservations }] },
  { ...command, missing: false, notes: [{ id: "note_001", text: command.request.fieldObservations }] },
])("prepares $name with the intended evidence", ({ request, review, missing, notes }) => {
  const prepared = prepareAIInput(request);
  if (!prepared.success) throw new Error(JSON.stringify(prepared.errors));
  const { input, evidence } = prepared;
  expect(input.months).toEqual(["2026-09", "2026-10", "2026-11"]);
  expect(input.metrics.find(metric => metric.id === "metric_attendance")).toMatchObject({
    valuesByMonth: [82, 78, missing ? null : 72],
    trend: missing ? "insufficient_data" : "decreasing",
    change: missing ? null : -10,
  });
  expect(evidence.has("gap_missing_attendance")).toBe(missing);
  expect(JSON.stringify(input)).not.toContain(review);
  expect(input.fieldObservations).toEqual(notes);
});
