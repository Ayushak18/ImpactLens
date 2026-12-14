import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/programme/insights/route";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { AISection } from "./components/ai-section";
import { requestInsights } from "./request-insights";

vi.mock("server-only", () => ({}));

const input = {
  programme: sampleProgramme,
  records: sampleRecords,
  fieldObservations: "Teachers reported irregular attendance.",
};
const signal = new AbortController().signal;
const result = {
  executive_summary: "Attendance declined.",
  insights: [{
    id: "insight_001", title: "Review attendance", category: "concern",
    evidence_ids: ["metric_attendance", "alert_declining_attendance", "note_001"],
    interpretation: "Attendance fell by 10 percentage points.",
    limitation: "The cause is unknown.",
  }],
  recommendations: [{
    id: "action_001", title: "Review registers", priority: "high",
    related_insight_ids: ["insight_001"], action: "Check attendance registers.", reason: "Verify the decline.",
  }],
  data_gaps: [{ evidence_id: "gap_causation", description: "Cause unknown.", impact: "Investigate further." }],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("renders original evidence from the insights route and excludes unrelated input fields", async () => {
  vi.stubEnv("GROQ_API_KEY", "test-only");
  const transport = vi.fn(async (url: string, init: RequestInit) => {
    if (url === "/api/programme/insights") {
      expect(init.signal).toBe(signal);
      expect(JSON.parse(String(init.body))).toEqual(input);
      return POST(new Request("http://localhost" + url, init));
    }
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(result) } }] });
  });
  vi.stubGlobal("fetch", transport);
  const submission = { ...input, warnings: ["do not send"] };
  const state = await requestInsights(submission, signal);
  expect(transport).toHaveBeenCalledTimes(2);
  expect(state.status).toBe("ready");
  const html = renderToStaticMarkup(createElement(AISection, { state }));
  for (const text of ["AI-generated", "Attendance declined.", "Concern", "82%", "72%", input.fieldObservations,
    "Review registers", "Suggested priority · high", "Investigate further.", "Causes remain unknown"]) {
    expect(html).toContain(text);
  }
});

const note = { type: "observation", data: { id: "note_001", text: "Test note" } };
it.each([
  [503, { success: false }],
  [200, { success: true, result: {}, evidence: [] }],
  [200, { success: true, result, evidence: [note, note] }],
  [200, { success: true, result, evidence: [{ type: "metric", data: note.data }] }],
])("rejects unsuccessful or malformed responses %#", async (status, body) => {
  vi.stubGlobal("fetch", async () => Response.json(body, { status }));
  await expect(requestInsights(input, signal)).rejects.toThrow();
});

it("withholds findings with missing citations", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ success: true, result, evidence: [note] }));
  await expect(requestInsights(input, signal)).rejects.toThrow("could not be verified");
});
