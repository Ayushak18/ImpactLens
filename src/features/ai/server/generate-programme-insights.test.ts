import { afterEach, expect, it, vi } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { prepareAIInput } from "./analysis-input";
import { generateProgrammeInsights } from "./generate-programme-insights";
import { reserveRequest, recordRateLimit } from "./groq-rate-limit";

vi.mock("server-only", () => ({}));

const prepared = prepareAIInput({ programme: sampleProgramme, records: sampleRecords });
if (!prepared.success) throw new Error("Invalid sample data");
const input = prepared.input;
const result = {
  executive_summary: "Insufficient evidence for further conclusions.",
  insights: [], recommendations: [], data_gaps: [],
};

function reply(content: string, finish_reason = "stop") {
  return Response.json({ choices: [{ message: { content }, finish_reason }] });
}

function mockProvider(model: string) {
  vi.stubEnv("GROQ_MODEL", model);
  vi.stubEnv("GROQ_API_KEY", "test-only");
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
  expect(await generateProgrammeInsights(input)).toEqual({ success: true, result });
  const request = JSON.parse(String(fetch.mock.calls[0][1]?.body));
  expect(request.messages.map((item: { role: string }) => item.role)).toEqual(["system", "user"]);
  expect(JSON.parse(request.messages[1].content)).toEqual(input);
  expect(request.response_format).toMatchObject({
    type: "json_schema",
    json_schema: { strict: true, schema: { additionalProperties: false } },
  });
});

it("skips the provider for invalid input or absent credentials", async () => {
  const fetch = mockProvider("offline");
  expect(await generateProgrammeInsights({ ...input, metrics: [] })).toMatchObject({ code: "INVALID_INPUT" });
  vi.stubEnv("GROQ_API_KEY", "");
  expect(await generateProgrammeInsights(input)).toMatchObject({ code: "NOT_CONFIGURED" });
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
  expect(await generateProgrammeInsights(input)).toEqual({ success: false, code });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("does not echo a provider error or retry invalid credentials", async () => {
  const fetch = mockProvider("auth");
  fetch.mockResolvedValueOnce(new Response("sensitive provider details", { status: 401 }));
  expect(await generateProgrammeInsights(input)).toEqual({ success: false, code: "PROVIDER_UNAVAILABLE" });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("handles the SDK timeout without repeating the request", async () => {
  const fetch = mockProvider("timeout");
  fetch.mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
  expect(await generateProgrammeInsights(input)).toEqual({ success: false, code: "TIMEOUT" });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("retries a temporary outage once and counts both attempts", async () => {
  const fetch = mockProvider("recover");
  fetch.mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(reply(JSON.stringify(result)));
  expect((await generateProgrammeInsights(input)).success).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  for (let i = 0; i < 28; i++) expect(reserveRequest("recover")).toBe(0);
  expect(reserveRequest("recover")).toBeGreaterThan(0);
});

it("stops after two attempts during an outage", async () => {
  const fetch = mockProvider("down");
  fetch.mockImplementation(async () => new Response("", { status: 502 }));
  expect(await generateProgrammeInsights(input)).toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("honours provider cooldowns independently of the local request limit", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const fetch = mockProvider("limited");
  fetch.mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after": "12" } }));
  expect(await generateProgrammeInsights(input)).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 12 });
  vi.setSystemTime(Date.now() + 5000);
  expect(await generateProgrammeInsights(input)).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 7 });
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 7000);
  expect(reserveRequest("limited")).toBe(0);
  expect(recordRateLimit("limited", null)).toBe(60);
});

it("blocks request 31 per model and releases slots after 60 seconds", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const fetch = mockProvider("busy");
  for (let i = 0; i < 30; i++) expect(reserveRequest("busy")).toBe(0);
  expect(await generateProgrammeInsights(input)).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 60 });
  expect(fetch).not.toHaveBeenCalled();
  expect(reserveRequest("other")).toBe(0);
  vi.setSystemTime(Date.now() + 60_000);
  expect(reserveRequest("busy")).toBe(0);
});

it.runIf(process.env.RUN_GROQ_SERVICE === "1")("checks live structured analysis with fictional inputs", async () => {
  const response = await generateProgrammeInsights(input);
  if (!response.success) throw new Error(response.code);
  expect(response.result.insights.length).toBeGreaterThan(0);
}, 35_000);
