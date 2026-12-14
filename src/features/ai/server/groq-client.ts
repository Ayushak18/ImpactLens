import "server-only";
import Groq from "groq-sdk";
import { isGroqKey } from "../groq-key";

// Never construct the SDK without an explicit key. It otherwise reads the environment.
export function createGroqClient(apiKey: string) {
  if (!isGroqKey(apiKey)) return null;

  return {
    model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    client: new Groq({
      apiKey,
      baseURL: "https://api.groq.com",
      logLevel: "off",
      fetchOptions: { redirect: "error", cache: "no-store" },
      timeout: 15_000,
      maxRetries: 1,
    }),
  };
}
