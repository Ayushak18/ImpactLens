import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/programme/insights/route";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { AnalysisDashboard } from "@/features/analytics/components/analysis-dashboard";
import { generateAnalyticalSummary } from "@/features/analytics/services/analytics.service";
import { initialSetup, setupReducer } from "@/features/programme/setup-state";
import { AISection } from "./components/ai-section";
import { verificationCases } from "./fixtures/verification-cases";
import { InsightsError, requestInsights } from "./request-insights";

vi.mock("server-only", () => ({}));

const provider = vi.fn<() => Response>();
const [, noNotes, incomplete] = verificationCases;

beforeEach(context => {
  vi.stubEnv("GROQ_API_KEY", "test-only");
  vi.stubEnv("GROQ_MODEL", context.task.id);
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url === "/api/programme/insights") {
      return POST(new Request("http://localhost" + url, options));
    }
    return provider();
  });
});

afterEach(() => {
  provider.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each([
  {
    fixture: noNotes, category: "concern", sources: ["metric_attendance"],
    summary: "Attendance fell from 82% to 72%.",
    limitation: "No field observations explain the decline.",
  },
  {
    fixture: incomplete, category: "insufficient_data", sources: ["gap_missing_attendance"],
    summary: "November attendance is missing.",
    limitation: "The full reporting period cannot be compared.",
  },
])("renders the evidence and limitation for $fixture.name", async ({ fixture, category, sources, summary, limitation }) => {
  const content = JSON.stringify({
    executive_summary: summary,
    insights: [{
      id: "finding", title: "Attendance", category, evidence_ids: sources,
      interpretation: summary, limitation,
    }],
    recommendations: [], data_gaps: [],
  });
  provider.mockImplementation(() => Response.json({ choices: [{ finish_reason: "stop", message: { content } }] }));
  const state = await requestInsights(fixture.request, new AbortController().signal);
  if (state.status !== "ready") throw new Error("Expected validated insights");
  expect([...state.evidence.keys()]).toEqual(sources);
  const html = renderToStaticMarkup(createElement(AISection, { state }));
  expect(html).toContain(summary);
  expect(html).toContain(limitation);
  expect(html).not.toContain("Field observation");
  expect(provider).toHaveBeenCalledOnce();
});

it.each([
  [408, "timed out", 1],
  [429, "request limit", 1],
  [503, "temporarily unavailable", 2],
] as const)("keeps numerical results visible after provider HTTP %i", async (status, message, attempts) => {
  const summary = generateAnalyticalSummary(sampleRecords);
  const pending = setupReducer(initialSetup, { type: "submit" });
  const dashboard = setupReducer(pending, {
    type: "completed", data: { programme: sampleProgramme, summary, warnings: [] },
  });
  provider.mockImplementation(() => new Response("private details", { status, headers: { "Retry-After": "30" } }));
  const error = await requestInsights(noNotes.request, new AbortController().signal).catch((cause: unknown) => cause);
  if (!(error instanceof InsightsError)) throw new Error("Expected a safe AI failure");
  expect(provider).toHaveBeenCalledTimes(attempts);
  const state = setupReducer(dashboard, {
    type: "insights",
    ai: { status: "unavailable", message: error.message, retryable: error.retryable, retryAt: error.retryAt },
  });
  if (state.status !== "dashboard") throw new Error("Dashboard was lost");
  expect(state.data.summary).toBe(summary);
  const html = renderToStaticMarkup(createElement(AnalysisDashboard, {
    data: state.data, onEdit: vi.fn(), onRetry: vi.fn(),
  }));
  expect(html.match(/<dd\b/g)).toHaveLength(8);
  expect(html).toContain(message);
  expect(html).not.toContain("private details");
  expect(html).not.toContain("AI-generated interpretation");
  if (status === 429) expect(html).toMatch(/<button[^>]*disabled[^>]*>Retry in \d+s/);
  else expect(html).toContain("Retry AI insights");
});
