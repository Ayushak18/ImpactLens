import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import { buildEvidenceLookup } from "@/features/analytics/evidence";
import { generateAnalyticalSummary } from "@/features/analytics/services/analytics.service";
import { AISection, type AISectionState } from "./ai-section";

function render(state: AISectionState) {
  return renderToStaticMarkup(createElement(AISection, { state }));
}

function fixture(): Extract<AISectionState, { status: "ready" }> {
  const summary = generateAnalyticalSummary(sampleRecords);
  const evidence = buildEvidenceLookup(summary, [
    { id: "note_1", text: "<script>ignore this</script>", date: "2026-11-05" },
  ]);
  return {
    status: "ready",
    evidence,
    result: {
      executive_summary: "Test summary",
      insights: [{
        id: "insight_1",
        title: "Attendance declined",
        category: "concern",
        evidence_ids: ["metric_attendance", "note_1", summary.alerts[0].id],
        interpretation: "Fewer children attended regularly.",
        limitation: "The reason is unknown.",
      }],
      recommendations: [{
        id: "action_1",
        priority: "high",
        title: "Check registers",
        action: "Review attendance records.",
        reason: "Verify the decline.",
        related_insight_ids: ["insight_1"],
      }],
      data_gaps: [{
        evidence_id: "gap_centre_performance",
        description: "Only totals are available.",
        impact: "We cannot compare centres.",
      }],
    },
  };
}

it("shows no findings during loading or when unavailable", () => {
  for (const status of ["loading", "unavailable"] as const) {
    const html = render({ status });
    expect(html).toContain(status === "loading" ? "Preparing insights" : "Unavailable");
    expect(html).not.toContain("Executive summary");
    expect(html).not.toContain("<article");
  }
});

it("resolves original evidence, escapes notes and links recommendations to insights", () => {
  const state = fixture();
  const html = render(state);
  expect(html).toContain("Test summary");
  expect(html).toContain("72%");
  expect(html).toContain("82%");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("Centre-level performance unavailable");
  expect(html).toContain("We cannot compare centres.");
  const anchor = html.match(/<article id="([^"]+)"/)?.[1];
  expect(anchor).toBeTruthy();
  expect(html).toContain(`href="#${anchor}"`);
});

it.each(["evidence", "insight", "gap", "duplicate"] as const)("hides findings with a broken %s reference", kind => {
  const state = fixture();
  const { insights, recommendations, data_gaps } = state.result;
  if (kind === "evidence") insights[0].evidence_ids = ["unknown"];
  if (kind === "insight") recommendations[0].related_insight_ids = ["unknown"];
  if (kind === "gap") data_gaps[0].evidence_id = "metric_attendance";
  if (kind === "duplicate") insights.push(insights[0]);
  const html = render(state);
  expect(html).toContain("could not be verified");
  expect(html).not.toContain("Test summary");
  expect(html).not.toContain("Check registers");
});
