import { afterEach, expect, it, vi } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { programmeSchema } from "@/features/programme/schemas/programme.schema";
import { POST as analyze } from "./analyze/route";
import { POST as insights } from "./insights/route";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each([
  ["organisation", 150],
  ["name", 150],
  ["objective", 500],
  ["beneficiaries", 500],
] as const)("enforces the %s limit of %i across both APIs", async (field, limit) => {
  const provider = vi.fn(async () => Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify({
      executive_summary: "Review the programme.", insights: [], recommendations: [], data_gaps: [],
    }) } }],
  }));
  vi.stubGlobal("fetch", provider);
  const submit = (route: "analyze" | "insights", value: string) => {
    const programme = { ...sampleProgramme, [field]: value };
    const request = new Request("http://localhost/api/programme/" + route, {
      method: "POST", headers: { "Content-Type": "application/json", ...(route === "insights" ? { Authorization: "Bearer gsk_test" } : {}) },
      body: JSON.stringify({ programme, records: sampleRecords }),
    });
    return route === "analyze" ? analyze(request) : insights(request);
  };

  const atLimit = "x".repeat(limit);
  for (const route of ["analyze", "insights"] as const) {
    const response = await submit(route, atLimit + "x");
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      success: false, errors: [{ field: "programme." + field, code: "INVALID_INPUT",
        message: `Use at most ${limit} characters.` }],
    });
  }
  expect(provider).not.toHaveBeenCalled();
  expect((await submit("analyze", atLimit)).status).toBe(200);
  expect((await submit("insights", atLimit)).status).toBe(200);
  expect(provider).toHaveBeenCalledOnce();
});

it("counts padding toward the limit while trimming valid text and rejecting blanks", () => {
  const parse = (name: string) => programmeSchema.safeParse({ ...sampleProgramme, name });
  expect(parse("  Reading  ").data?.name).toBe("Reading");
  expect(parse("   ").success).toBe(false);
  expect(parse("x".repeat(150) + " ").success).toBe(false);
});
