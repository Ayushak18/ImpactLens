import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import * as analytics from "@/features/analytics/services/analytics.service";
import { POST } from "./route";

const url = "http://localhost/api/programme/analyze";
const payload = { programme: sampleProgramme, records: sampleRecords };
const [sep, oct, nov] = sampleRecords;

async function send(input: unknown, status: number) {
  const response = await POST(new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(input),
  }));
  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toContain("application/json");
  return response.json();
}

describe("POST /api/programme/analyze", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sorts records and derives the summary independently of supplied results", async () => {
    const result = await send({
      ...payload,
      records: [nov, sep, oct],
      summary: { totalExpenditure: 1 },
      warnings: [{ code: "FAKE" }],
      thresholds: { minimumSessionCompletion: 100 },
    }, 200);
    expect(result).toMatchObject({
      success: true,
      programme: sampleProgramme,
      summary: {
        period: { start: "2026-09", end: "2026-11" },
        recordCount: 3, totalExpenditure: 260000, warnings: [],
      },
    });
    expect(result.summary.metrics).toHaveLength(8);
    expect(result.summary.alerts).toHaveLength(3);
    expect(result.summary.dataGaps).toHaveLength(4);
  });

  it("retains warning positions before sorting and exposes calendar gaps", async () => {
    const result = await send({
      ...payload, records: [{ ...nov, attendance: null, teachers: 0 }, sep],
    }, 200);
    expect(result.summary.totalExpenditure).toBeNull();
    expect(result.summary.warnings).toMatchObject([
      { code: "MISSING_ATTENDANCE", row: 1, month: "2026-11" },
      { code: "ZERO_TEACHERS", row: 1 },
      { code: "MISSING_REPORTING_PERIOD", month: "2026-10" },
    ]);
  });

  it("allows a single reporting month", async () => {
    const result = await send({ ...payload, records: [sep] }, 200);
    expect(result.summary.warnings).toMatchObject([{ code: "INSUFFICIENT_HISTORY" }]);
    expect(result.summary.metrics[0].change).toBeNull();
  });

  it.each([
    { input: null, field: "body" },
    { input: { records: [sep] }, field: "programme" },
    { input: { ...payload, programme: { ...sampleProgramme, name: " " } }, field: "programme.name" },
    { input: { ...payload, records: [] }, field: "records" },
    { input: { ...payload, records: [null] }, field: "records.0" },
    { input: { ...payload, records: [{ ...sep, attendance: "82" }] }, field: "records.0.attendance" },
    { input: { ...payload, records: [sep, { ...oct, assessed: 999 }] }, field: "records.1.assessed" },
  ])("rejects invalid input at $field", async ({ input, field }) => {
    const result = await send(input, 422);
    expect(result).toMatchObject({ success: false, errors: [{ code: "INVALID_INPUT", field }] });
    expect(result).not.toHaveProperty("summary");
  });

  it("blocks duplicate months", async () => {
    const result = await send({ ...payload, records: [sep, sep] }, 422);
    expect(result.errors).toMatchObject([{ code: "DUPLICATE_MONTH", month: sep.month }]);
  });

  it("accepts exactly 1,000 monthly records and rejects larger arrays", async () => {
    const records = Array.from({ length: 1000 }, (_, i) => ({
      ...sep, month: new Date(Date.UTC(1900, i, 1)).toISOString().slice(0, 7),
    }));
    expect((await send({ ...payload, records }, 200)).summary.recordCount).toBe(1000);
    const result = await send({ ...payload, records: [...records, nov] }, 422);
    expect(result.errors).toMatchObject([{ code: "TOO_MANY_RECORDS" }]);
  });

  it.each([
    ["text/plain", 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["application/json", 400, "INVALID_JSON"],
  ])("rejects malformed requests using %s", async (type, status, code) => {
    const response = await POST(new Request(url, {
      method: "POST", headers: { "Content-Type": type }, body: "{",
    }));
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ success: false, errors: [{ code }] });
  });

  it("keeps unexpected service errors private", async () => {
    vi.spyOn(analytics, "generateAnalyticalSummary").mockImplementationOnce(() => {
      throw new Error("private details");
    });
    const result = await send(payload, 500);
    expect(result.errors).toMatchObject([{ code: "INTERNAL_SERVER_ERROR" }]);
    expect(JSON.stringify(result)).not.toContain("private details");
  });
});
