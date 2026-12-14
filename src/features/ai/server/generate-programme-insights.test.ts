import { afterEach, expect, it, vi } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { prepareAIInput } from "./analysis-input";
import { generateProgrammeInsights } from "./generate-programme-insights";
import { quotaScope, reserveRequest, recordRateLimit } from "./groq-rate-limit";

vi.mock("server-only", () => ({}));

const testKey = "gsk_test";
const sample = prepareAIInput({ programme: sampleProgramme, records: sampleRecords });
if (!sample.success) throw new Error("Invalid sample data");
const prepared = sample;
const result = {
  executive_summary: "Insufficient evidence for further conclusions.",
  insights: [], recommendations: [], data_gaps: [],
};

function reply(content: string, finish_reason = "stop") {
  return Response.json({ choices: [{ message: { content }, finish_reason }] });
}

function mockProvider(model: string) {
  vi.stubEnv("GROQ_MODEL", model);
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("sends separate instructions and validated input with a strict schema", async () => {
  const fetch = mockProvider("success");
  fetch.mockResolvedValueOnce(reply(JSON.stringify(result)));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: true, result });
  const request = JSON.parse(String(fetch.mock.calls[0][1]?.body));
  expect(request.messages.map((item: { role: string }) => item.role)).toEqual(["system", "user"]);
  expect(JSON.parse(request.messages[1].content)).toEqual(prepared.input);
  expect(request.response_format).toMatchObject({
    type: "json_schema",
    json_schema: { strict: true, schema: { additionalProperties: false } },
  });
});

it("skips the provider for invalid input or absent credentials", async () => {
  const fetch = mockProvider("offline");
  expect(await generateProgrammeInsights({ ...prepared, input: { ...prepared.input, metrics: [] } }, testKey)).toMatchObject({ code: "INVALID_INPUT" });
  expect(await generateProgrammeInsights(prepared, "")).toMatchObject({ code: "INVALID_KEY" });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  ["bad json", "invalid", "stop", "INVALID_JSON"],
  ["wrong shape", "{}", "stop", "INVALID_RESPONSE"],
  ["truncated", JSON.stringify(result), "length", "INVALID_RESPONSE"],
  ["empty", "", "stop", "INVALID_RESPONSE"],
])("rejects %s without retry", async (name, content, reason, code) => {
  const fetch = mockProvider(name);
  fetch.mockResolvedValueOnce(reply(content, reason));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("does not echo a provider error or retry invalid credentials", async () => {
  const fetch = mockProvider("auth");
  fetch.mockResolvedValueOnce(new Response("sensitive provider details", { status: 401 }));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "INVALID_KEY" });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("handles the SDK timeout without repeating the request", async () => {
  const fetch = mockProvider("timeout");
  fetch.mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "TIMEOUT" });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("retries a temporary outage once and counts both attempts", async () => {
  const fetch = mockProvider("recover");
  fetch.mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(reply(JSON.stringify(result)));
  expect((await generateProgrammeInsights(prepared, testKey)).success).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  for (let i = 0; i < 28; i++) expect(reserveRequest(quotaScope("recover", testKey))).toBe(0);
  expect(reserveRequest(quotaScope("recover", testKey))).toBeGreaterThan(0);
});

it("stops after two attempts during an outage", async () => {
  const fetch = mockProvider("down");
  fetch.mockImplementation(async () => new Response("", { status: 502 }));
  expect(await generateProgrammeInsights(prepared, testKey)).toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("honours provider cooldowns independently of the local request limit", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const fetch = mockProvider("limited");
  fetch.mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after": "12" } }));
  expect(await generateProgrammeInsights(prepared, testKey)).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 12 });
  vi.setSystemTime(Date.now() + 5000);
  expect(await generateProgrammeInsights(prepared, testKey)).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 7 });
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 7000);
  expect(reserveRequest(quotaScope("limited", testKey))).toBe(0);
  expect(recordRateLimit(quotaScope("limited", testKey), null)).toBe(60);
});

it("blocks request 31 per model and releases slots after 60 seconds", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const fetch = mockProvider("busy");
  for (let i = 0; i < 30; i++) expect(reserveRequest(quotaScope("busy", testKey))).toBe(0);
  expect(await generateProgrammeInsights(prepared, testKey)).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 60 });
  expect(fetch).not.toHaveBeenCalled();
  expect(reserveRequest(quotaScope("other", testKey))).toBe(0);
  vi.setSystemTime(Date.now() + 60_000);
  expect(reserveRequest(quotaScope("busy", testKey))).toBe(0);
});

it.runIf(process.env.RUN_GROQ_SERVICE === "1")("checks live structured analysis with fictional inputs", async () => {
  const response = await generateProgrammeInsights(prepared, process.env.GROQ_TEST_KEY ?? "");
  if (!response.success) throw new Error(response.code);
  expect(response.result.insights.length).toBeGreaterThan(0);
}, 35_000);

function citedResult() {
  return {
    executive_summary: "Attendance fell during the reporting period.",
    insights: [{
      id: "insight_001",
      category: "concern",
      title: "Attendance declined",
      interpretation: "Attendance fell by 10 percentage points.",
      limitation: "The cause is unknown.",
      evidence_ids: ["metric_attendance", "alert_declining_attendance", "gap_causation"],
    }],
    recommendations: [{
      id: "action_001",
      title: "Review attendance",
      action: "Check attendance registers.",
      reason: "Investigate the decline.",
      priority: "medium",
      related_insight_ids: ["insight_001"],
    }],
    data_gaps: [{
      evidence_id: "gap_causation",
      description: "The cause is uncertain.",
      impact: "Check other evidence before taking action.",
    }],
  };
}

it("accepts the four original source types and preserves all deterministic gaps", async () => {
  const source = prepareAIInput({
    programme: sampleProgramme,
    records: sampleRecords,
    fieldObservations: "Staff reported irregular attendance.",
  });
  if (!source.success) throw new Error("Expected valid analysis");
  const original = structuredClone(source.input.dataGaps);
  const output = citedResult();
  output.insights[0].evidence_ids.push("note_001");
  const fetch = mockProvider("grounded");
  fetch.mockImplementation(async () => reply(JSON.stringify(output)));
  expect(await generateProgrammeInsights(source, testKey)).toEqual({ success: true, result: output });
  expect(source.input.dataGaps).toEqual(original);
  for (const gap of original) {
    expect(source.evidence.get(gap.id)).toEqual({ type: "data_gap", data: gap });
  }
  // The same note ID must not be accepted for a different request without notes.
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "INVALID_EVIDENCE" });
});

it.each(["metric_unknown", "alert_unknown", "gap_unknown", "note_unknown"])(
  "rejects the entire response for one fabricated reference %s without retry",
  async id => {
    const output = citedResult();
    output.insights[0].evidence_ids.push(id);
    const fetch = mockProvider(id);
    fetch.mockResolvedValueOnce(reply(JSON.stringify(output)));
    expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "INVALID_EVIDENCE" });
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);

it("rejects a fabricated gap explanation even when insight citations are valid", async () => {
  const output = citedResult();
  output.data_gaps[0].evidence_id = "gap_missing_attendance";
  mockProvider("unknown-gap").mockResolvedValueOnce(reply(JSON.stringify(output)));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "INVALID_EVIDENCE" });
});

it("rejects a gap reference that resolves to another source type", async () => {
  const evidence = new Map(prepared.evidence);
  evidence.set("gap_causation", { type: "observation", data: { id: "gap_causation", text: "Note" } });
  mockProvider("wrong-type").mockResolvedValueOnce(reply(JSON.stringify(citedResult())));
  expect(await generateProgrammeInsights({ ...prepared, evidence }, testKey)).toEqual({
    success: false, code: "INVALID_EVIDENCE",
  });
});

it.each(["insight", "recommendation"])("rejects an %s ID that shadows a source ID", async kind => {
  const output = citedResult();
  if (kind === "insight") {
    output.insights[0].id = "metric_attendance";
    output.recommendations[0].related_insight_ids = ["metric_attendance"];
  } else {
    output.recommendations[0].id = "metric_attendance";
  }
  mockProvider(kind).mockResolvedValueOnce(reply(JSON.stringify(output)));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "INVALID_EVIDENCE" });
});

it.each(["missing", "duplicate", "orphan"])("rejects %s references at the schema boundary", async kind => {
  const output = citedResult();
  if (kind === "missing") output.insights[0].evidence_ids = [];
  if (kind === "duplicate") output.insights[0].evidence_ids.push("metric_attendance");
  if (kind === "orphan") output.recommendations[0].related_insight_ids = ["insight_unknown"];
  mockProvider(kind).mockResolvedValueOnce(reply(JSON.stringify(output)));
  expect(await generateProgrammeInsights(prepared, testKey)).toEqual({ success: false, code: "INVALID_RESPONSE" });
});
