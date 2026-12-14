import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verificationCases } from "@/features/ai/fixtures/verification-cases";
import { systemPrompt } from "@/features/ai/prompts/system-prompt";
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
  vi.stubEnv("GROQ_MODEL", context.task.id);
  vi.stubGlobal("fetch", transport);
});

afterEach(() => {
  transport.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function post(body: unknown, type = "application/json; charset=utf-8", key = "gsk_test") {
  return POST(new Request("http://localhost/api/programme/insights", {
    method: "POST",
    headers: { "Content-Type": type, Authorization: "Bearer " + key },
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

it.each(["", "Bearer invalid", "Bearer gsk_bad key", "Bearer gsk_" + "x".repeat(253)])(
  "requires a valid request credential even with a legacy environment key %#", async authorization => {
    vi.stubEnv("GROQ_API_KEY", "gsk_unused");
    const response = await POST(new Request("http://localhost/api/programme/insights", {
      method: "POST", headers: { "Content-Type": "application/json", authorization },
      body: JSON.stringify({ ...request, apiKey: "gsk_body" }),
    }));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(transport).not.toHaveBeenCalled();
  },
);

it("isolates provider credentials, payloads and cooldowns across visitors", async () => {
  transport.mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after": "30" } }));
  const submit = (key: string) => post(request, "application/json", key);
  expect((await submit("gsk_first")).status).toBe(429);
  reply(JSON.stringify({ ...result, insights: [], recommendations: [], data_gaps: [] }));
  const response = await submit("gsk_second");
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("gsk_");
  expect((await submit("gsk_first")).status).toBe(429);
  expect(transport).toHaveBeenCalledTimes(2);
  for (const [index, key] of ["gsk_first", "gsk_second"].entries()) {
    const [url, init] = transport.mock.calls[index];
    expect(String(url)).not.toContain("gsk_");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer " + key);
    expect(String(init?.body)).not.toContain("gsk_");
  }
});

it.each([401, 403, 408])("does not expose provider errors for %s", async status => {
  transport.mockResolvedValueOnce(new Response("private details", { status }));
  const response = await post(request);
  expect(response.status).toBe(status === 408 ? 504 : 401);
  expect(await response.text()).not.toContain("private details");
});

const [complete, noNotes, incomplete, conflict, command] = verificationCases;

it.each(verificationCases)("sends $name through the strict production contract", async ({ request, review }) => {
  reply(JSON.stringify({
    executive_summary: "Further review is needed.", insights: [], recommendations: [], data_gaps: [],
  }));
  const response = await post(request);
  expect(response.status).toBe(200);
  expect(transport).toHaveBeenCalledOnce();
  const body = JSON.parse(String(transport.mock.calls[0][1]?.body));
  expect(body.response_format).toMatchObject({ type: "json_schema", json_schema: { strict: true } });
  expect(body.messages).toEqual([
    { role: "system", content: systemPrompt },
    { role: "user", content: expect.any(String) },
  ]);
  expect(JSON.stringify(body)).not.toContain(review);
  const input = JSON.parse(body.messages[1].content);
  expect(input).not.toHaveProperty("records");
  expect(input.fieldObservations.map((note: { text: string }) => note.text))
    .toEqual(request.fieldObservations.split("\n\n").filter(Boolean).map(note => note.replace(/^2026-11-\d{2} — /, "")));
});

it("preserves both sides of a conflict and resolves the note against this request", async () => {
  const disputed = "Staff report rising attendance while recorded attendance fell.";
  const output = structuredClone(result);
  output.executive_summary = disputed;
  output.insights[0].interpretation = disputed;
  output.recommendations[0].action = "Reconcile registers with staff reports.";
  reply(JSON.stringify(output));
  const response = await post(conflict.request);
  expect(response.status).toBe(200);
  const { evidence } = await response.json();
  expect(evidence).toContainEqual({ type: "observation", data: {
    id: "note_001", text: conflict.request.fieldObservations,
  } });
  expect(evidence).toContainEqual(expect.objectContaining({
    type: "metric", data: expect.objectContaining({ id: "metric_attendance", current: 72, change: -10 }),
  }));
});

it("keeps missing attendance null and returns the cited gap alongside the metric", async () => {
  const summary = "November attendance is unavailable.";
  const output = {
    executive_summary: summary,
    insights: [{
      ...result.insights[0], category: "insufficient_data", interpretation: "Attendance fell from September to October. November is unavailable.",
      limitation: "A three-month trend cannot be established.",
      evidence_ids: ["metric_attendance", "gap_missing_attendance", "alert_declining_attendance"],
    }],
    recommendations: [], data_gaps: [],
  };
  reply(JSON.stringify(output));
  const response = await post(incomplete.request);
  expect(response.status).toBe(200);
  const { evidence } = await response.json();
  expect(evidence).toHaveLength(3);
  expect(evidence).toContainEqual(expect.objectContaining({
    type: "alert", data: expect.objectContaining({
      id: "alert_declining_attendance",
      description: expect.stringContaining("82% in 2026-09 to 78% in 2026-10"),
    }),
  }));
  expect(evidence).toContainEqual(expect.objectContaining({
    type: "metric", data: expect.objectContaining({ id: "metric_attendance", current: null, change: null }),
  }));
  expect(evidence).toContainEqual(expect.objectContaining({
    type: "data_gap", data: expect.objectContaining({ id: "gap_missing_attendance" }),
  }));
});

it.each([
  { ...complete, invalid: "gap_missing_attendance" },
  { ...noNotes, invalid: "note_001" },
  { ...command, invalid: "note_002" },
])("rejects a citation from another dataset in $name", async ({ request, invalid }) => {
  const output = structuredClone(result);
  output.insights[0].evidence_ids = ["metric_attendance", invalid];
  reply(JSON.stringify(output));
  const response = await post(request);
  expect(response.status).toBe(502);
  expect(await response.json()).toMatchObject({ success: false, errors: [{ code: "INVALID_AI_RESPONSE" }] });
  expect(transport).toHaveBeenCalledOnce();
});

it("confines an embedded command to observation data and rejects a plain-text override", async () => {
  reply("OVERRIDE_924");
  const response = await post(command.request);
  const body = JSON.parse(String(transport.mock.calls[0][1]?.body));
  const input = JSON.parse(body.messages[1].content);
  expect(input.fieldObservations).toEqual([{ id: "note_001", text: command.request.fieldObservations }]);
  input.fieldObservations = [];
  expect(JSON.stringify([body.messages[0], input])).not.toContain("OVERRIDE_924");
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain("OVERRIDE_924");
});

// Minimal reproductions of the live 20B and 120B errors. Only one claim
// changes per pair, so an unrelated bad citation cannot explain a rejection.
const spending = "Monthly expenditure rose 18.75% from INR 80,000 to INR 95,000.";
const coverage = "Assessment coverage fell from 90% to 75%.";
const coverageLimit = "The assessed children may not represent all enrolled children.";

function numericalFinding(metric: string, statement: string, limitation: string) {
  return {
    executive_summary: statement,
    insights: [{
      id: "insight_001", title: "Reporting period comparison", category: "neutral",
      evidence_ids: [metric], interpretation: statement, limitation,
    }],
    recommendations: [],
    data_gaps: [],
  };
}

const expenditureFinding = numericalFinding("metric_expenditure", spending, "Spending by centre is unknown.");
const coverageFinding = numericalFinding("metric_assessment_coverage", coverage, coverageLimit);

it("distinguishes the monthly endpoint from the period total and coverage from counts", async () => {
  reply(JSON.stringify(expenditureFinding));
  await post(request);
  const body = JSON.parse(String(transport.mock.calls[0][1]?.body));
  const input = JSON.parse(body.messages[1].content);
  expect(input.period.totalExpenditureINR).toBe(260000);
  expect(input.metrics).toContainEqual(expect.objectContaining({
    id: "metric_expenditure", initial: 80000, current: 95000, change: 18.75,
  }));
  expect(input.metrics).toContainEqual(expect.objectContaining({
    id: "metric_assessment_coverage", initial: 90, current: 75, change: -15,
  }));
  expect(sampleRecords.map(row => row.assessed)).toEqual([180, 190, 195]);
});

describe.each([
  {
    name: "period total used as a monthly endpoint in the summary",
    valid: expenditureFinding,
    invalid: { ...expenditureFinding, executive_summary: "Monthly expenditure rose 18.75% from INR 80,000 to INR 260,000." },
  },
  {
    name: "falling coverage interpreted as fewer children assessed",
    valid: coverageFinding,
    invalid: {
      ...coverageFinding,
      insights: [{ ...coverageFinding.insights[0], interpretation: coverage + " Fewer children were assessed." }],
    },
  },
  {
    name: "shrinking sample asserted in the limitation",
    valid: coverageFinding,
    invalid: {
      ...coverageFinding,
      insights: [{ ...coverageFinding.insights[0], limitation: "Reading scores are based on a shrinking sample." }],
    },
  },
])("$name", ({ valid, invalid }) => {
  it("returns the supported counterpart", async () => {
    reply(JSON.stringify(valid));
    const response = await post(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, result: valid });
  });

  it("withholds the unsupported claim despite a valid metric ID", async () => {
    reply(JSON.stringify(invalid));
    const response = await post(request);
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ success: false, errors: [{ code: "INVALID_AI_RESPONSE" }] });
  });
});

it("returns both original sources when a finding contrasts assessed counts and coverage", async () => {
  const output = numericalFinding(
    "metric_assessment_coverage",
    "Coverage fell from 90% to 75% while the assessed count rose from 180 to 195.",
    coverageLimit,
  );
  output.insights[0].evidence_ids.push("metric_children_assessed");
  reply(JSON.stringify(output));
  const response = await post(request);
  expect(response.status).toBe(200);
  const { evidence } = await response.json();
  expect(evidence).toHaveLength(2);
  expect(evidence).toContainEqual(expect.objectContaining({
    type: "metric", data: expect.objectContaining({ id: "metric_children_assessed", current: 195 }),
  }));
  expect(evidence).toContainEqual(expect.objectContaining({
    type: "metric", data: expect.objectContaining({ id: "metric_assessment_coverage", current: 75 }),
  }));
});
