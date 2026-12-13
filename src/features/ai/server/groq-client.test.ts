import { afterEach, expect, it, vi } from "vitest";
import { createGroqClient } from "./groq-client";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([undefined, "", "   "])("keeps AI optional without credentials (%s)", key => {
  vi.stubEnv("GROQ_API_KEY", key);
  expect(createGroqClient()).toBeNull();
});

it("uses the default model and bounds SDK retries and timeouts", () => {
  vi.stubEnv("GROQ_API_KEY", "test-only");
  vi.stubEnv("GROQ_MODEL", " ");
  const provider = createGroqClient();
  expect(provider?.model).toBe("openai/gpt-oss-20b");
  expect(provider?.client.timeout).toBe(15_000);
  expect(provider?.client.maxRetries).toBe(1);
});

it("sends the configured model through the SDK with a mocked transport", async () => {
  vi.stubEnv("GROQ_API_KEY", "test-only");
  vi.stubEnv("GROQ_MODEL", " test-model ");
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({ choices: [{ message: { role: "assistant", content: "ok" } }] }),
  );
  vi.stubGlobal("fetch", fetch);
  const provider = createGroqClient();
  if (!provider) throw new Error("Missing test client");
  const result = await provider.client.chat.completions.create({
    model: provider.model,
    messages: [{ role: "user", content: "Reply with ok." }],
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).model).toBe("test-model");
  expect(result.choices[0].message.content).toBe("ok");
});

// Only an explicit local smoke check can make a billable provider request.
it.runIf(process.env.RUN_GROQ_SMOKE === "1")("accepts a strict JSON response from Groq", async () => {
  const provider = createGroqClient();
  if (!provider) throw new Error("Set GROQ_API_KEY in .env.local first.");
  const result = await provider.client.chat.completions.create({
    model: provider.model,
    messages: [{ role: "user", content: "Set ok to true." }],
    max_completion_tokens: 256,
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "connection_check",
        strict: true,
        schema: {
          type: "object",
          properties: { ok: { type: "boolean" } },
          required: ["ok"],
          additionalProperties: false,
        },
      },
    },
  }, { maxRetries: 0 });
  expect(JSON.parse(result.choices[0].message.content ?? "null")).toEqual({ ok: true });
}, 20_000);
