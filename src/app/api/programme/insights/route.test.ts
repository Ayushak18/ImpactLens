import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

const request = { programme: sampleProgramme, records: sampleRecords };
const result = {
  executive_summary: "Attendance declined.",
  insights: [{
    id: "insight_001", title: "Attendance", category: "concern",
    evidence_ids: ["metric_attendance", "note_001"],
    interpretation: "Attendance fell by 10 percentage points.",
    limitation: "The reason is unknown.",
  }],
  recommendations: [{
    id: "action_001", title: "Review attendance", priority: "high",
    related_insight_ids: ["insight_001"], action: "Check registers.", reason: "Verify the decline.",
  }],
  data_gaps: [{ evidence_id: "gap_causation", description: "Cause unknown.", impact: "Investigate." }],
};

const transport = vi.fn<typeof fetch>();
beforeEach(context => {
  vi.stubEnv("GROQ_API_KEY", "test-only");
  vi.stubEnv("GROQ_MODEL", context.task.id);
  vi.stubGlobal("fetch", transport);
});

afterEach(() => {
  transport.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function post(body: unknown, type = "application/json; charset=utf-8") {
  return POST(new Request("http://localhost/api/programme/insights", {
    method: "POST",
    headers: { "Content-Type": type },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

function reply(content: string) {
  transport.mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: "stop", message: { content } }],
  }));
}

it("recomputes facts and returns only original cited sources with verified insights", async () => {
  reply(JSON.stringify(result));
  const response = await post({
    ...request,
    records: [...sampleRecords].reverse(),
    summary: { metrics: [{ current: 9999 }] },
    fieldObservations: "Teachers reported absences.\n\nUncited note.",
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const data = await response.json();
  expect(data.result).toEqual(result);
  expect(data.evidence).toHaveLength(3);
  expect(data.evidence).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: "metric", data: expect.objectContaining({ id: "metric_attendance", current: 72 }) }),
    expect.objectContaining({ type: "observation", data: { id: "note_001", text: "Teachers reported absences." } }),
    expect.objectContaining({ type: "data_gap", data: expect.objectContaining({ id: "gap_causation" }) }),
  ]));
  expect(JSON.stringify(data)).not.toContain("Uncited note");
  const promptInput = JSON.parse(JSON.parse(String(transport.mock.calls[0][1]?.body)).messages[1].content);
  expect(promptInput.months).toEqual(["2026-09", "2026-10", "2026-11"]);
  expect(promptInput).not.toHaveProperty("records");
  expect(JSON.stringify(promptInput)).not.toContain("9999");
});

it("accepts an analysis without notes or findings", async () => {
  reply(JSON.stringify({ ...result, insights: [], recommendations: [], data_gaps: [] }));
  const response = await post(request);
  expect(await response.json()).toMatchObject({ success: true, evidence: [] });
});

it.each([
  [415, "UNSUPPORTED_MEDIA_TYPE", request, "text/plain"],
  [400, "INVALID_JSON", "{", "application/json"],
  [422, "INVALID_INPUT", { ...request, programme: {} }, "application/json"],
  [422, "DUPLICATE_MONTH", { ...request, records: [sampleRecords[0], sampleRecords[0]] }, "application/json"],
  [422, "TOO_MANY_RECORDS", { ...request, records: Array(1001).fill(sampleRecords[0]) }, "application/json"],
  [422, "INVALID_OBSERVATIONS", { ...request, fieldObservations: "x".repeat(2001) }, "application/json"],
] as const)("rejects %s %s before calling Groq", async (status, code, body, type) => {
  const response = await post(body, type);
  expect(response.status).toBe(status);
  const data = await response.json();
  expect(data).toMatchObject({ success: false, errors: expect.arrayContaining([expect.objectContaining({ code })]) });
  if (code === "INVALID_INPUT") {
    expect(data.errors.map((error: { field: string }) => error.field).sort()).toEqual([
      "programme.beneficiaries", "programme.name", "programme.objective", "programme.organisation",
    ]);
  }
  expect(transport).not.toHaveBeenCalled();
});

it.each(["invalid JSON", "{}", JSON.stringify(result)])("withholds malformed or ungrounded output %#", async content => {
  // No observation was supplied, so note_001 is an invalid citation.
  reply(content);
  const response = await post(request);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    success: false, errors: [{ severity: "error", code: "INVALID_AI_RESPONSE", message: expect.any(String) }],
  });
  expect(transport).toHaveBeenCalledTimes(1);
});

it("forwards the provider cooldown and blocks another request locally", async () => {
  transport.mockResolvedValueOnce(new Response("private details", { status: 429, headers: { "Retry-After": "30" } }));
  const response = await post(request);
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("30");
  expect(await response.json()).toMatchObject({ retryAfterSeconds: 30 });
  expect((await post(request)).status).toBe(429);
  expect(transport).toHaveBeenCalledTimes(1);
});

it("returns 503 without a configured key", async () => {
  vi.stubEnv("GROQ_API_KEY", "");
  expect((await post(request)).status).toBe(503);
  expect(transport).not.toHaveBeenCalled();
});

it.each([401, 408])("does not expose provider errors for %s", async status => {
  transport.mockResolvedValueOnce(new Response("private details", { status }));
  const response = await post(request);
  expect(response.status).toBe(status === 408 ? 504 : 503);
  expect(await response.text()).not.toContain("private details");
});
