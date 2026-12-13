import { describe, expect, it } from "vitest";
import { sampleObservations, sampleRecords } from "@/data/sample-programme";
import { buildEvidenceLookup } from "./evidence";
import { generateAnalyticalSummary } from "./services/analytics.service";

describe("buildEvidenceLookup", () => {
  const summary = generateAnalyticalSummary(sampleRecords);

  it("resolves each type of evidence to its original object", () => {
    const lookup = buildEvidenceLookup(summary, sampleObservations);
    expect(lookup.size).toBe(8 + 3 + 4 + 4);
    expect(lookup.get("metric_enrolment")?.data).toBe(summary.metrics[0]);
    expect(lookup.get("note_001")?.data).toBe(sampleObservations[0]);
    expect(lookup.get("alert_teaching_capacity")?.type).toBe("alert");
    expect(lookup.get("gap_individual_progress")?.type).toBe("data_gap");
    for (const item of [...summary.alerts, ...summary.dataGaps]) {
      for (const id of item.relatedMetricIds) expect(lookup.get(id)?.type).toBe("metric");
    }
  });

  it("rejects duplicate IDs within and across evidence categories", () => {
    const note = sampleObservations[0];
    expect(() => buildEvidenceLookup(summary, [note, note])).toThrow(/Duplicate/);
    expect(() => buildEvidenceLookup(summary, [{ ...note, id: summary.metrics[0].id }])).toThrow(/Duplicate/);
  });

  it.each(["missing", "gap_individual_progress"])("rejects an invalid metric link to %s", (id) => {
    const alert = { ...summary.alerts[0], relatedMetricIds: [id] };
    expect(() => buildEvidenceLookup({ ...summary, alerts: [alert] })).toThrow(/Invalid metric/);
  });
});
