import "server-only";
import Groq from "groq-sdk";

// Read credentials only when AI is requested. Numerical analysis needs no key.
export function createGroqClient() {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
    client: new Groq({
      apiKey,
      timeout: 15_000,
      maxRetries: 1,
    }),
  };
}
