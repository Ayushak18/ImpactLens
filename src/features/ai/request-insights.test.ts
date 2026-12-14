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
  const transport = vi.fn(async (url: string, init: RequestInit) => {
    if (url === "/api/programme/insights") {
      expect(init.signal).toBe(signal);
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer gsk_test");
      expect(JSON.parse(String(init.body))).toEqual(input);
      return POST(new Request("http://localhost" + url, init));
    }
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(result) } }] });
  });
  vi.stubGlobal("fetch", transport);
  const submission = { ...input, warnings: ["do not send"] };
  const state = await requestInsights(submission, signal, "gsk_test");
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
  await expect(requestInsights(input, signal, "gsk_test")).rejects.toThrow();
});

it.each([
  ["12", 30, 12],
  ["invalid", 30, 30],
  [null, undefined, 60],
] as const)("respects rate limits with Retry-After %s", async (header, retryAfterSeconds, seconds) => {
  const headers = new Headers();
  if (header) headers.set("Retry-After", header);
  const fetchMock = vi.fn(async () => Response.json({ retryAfterSeconds }, { status: 429, headers }));
  vi.stubGlobal("fetch", fetchMock);
  const start = Date.now();
  const error = await requestInsights(input, signal, "gsk_test").catch(error => error);
  expect(error.retryAt).toBeGreaterThanOrEqual(start + seconds * 1000);
  expect(error.retryAt).toBeLessThanOrEqual(Date.now() + seconds * 1000);
  expect(fetchMock).toHaveBeenCalledOnce();
});

it.each([
  [401, "INVALID_KEY", false, "Groq API key"],
  [503, "PROVIDER_UNAVAILABLE", true, "temporarily unavailable"],
  [422, "INVALID_INPUT", false, "Edit your inputs"],
  [504, "TIMEOUT", true, "timed out"],
  [502, "INVALID_AI_RESPONSE", true, "verified"],
] as const)("handles %s %s safely", async (status, code, retryable, message) => {
  const errors = [{ code, message: "private provider details" }];
  vi.stubGlobal("fetch", async () => Response.json({ errors }, { status }));
  const error = await requestInsights(input, signal, "gsk_test").catch(error => error);
  expect(error.retryable).toBe(retryable);
  const html = renderToStaticMarkup(createElement(AISection, {
    state: { status: "unavailable", message: error.message, retryable: error.retryable },
    onRetry: vi.fn(),
  }));
  expect(html).toContain(message);
  expect(html).not.toContain("private provider details");
  expect(html.includes("Retry AI insights")).toBe(retryable);
});

it("withholds findings with missing citations", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ success: true, result, evidence: [note] }));
  await expect(requestInsights(input, signal, "gsk_test")).rejects.toThrow("could not be verified");
});

it.each(["", "bad-key", "gsk_bad\nvalue", "gsk_" + "a".repeat(253)])(
  "never transmits a malformed credential %#", async key => {
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    await expect(requestInsights(input, signal, key)).rejects.toMatchObject({ retryable: false });
    expect(transport).not.toHaveBeenCalled();
  },
);

it("explains how to opt in without displaying a provider failure", () => {
  const html = renderToStaticMarkup(createElement(AISection, { state: { status: "skipped" } }));
  expect(html).toContain("Edit inputs");
  expect(html).not.toContain("Unavailable");
  expect(html).not.toContain("Retry AI insights");
});
