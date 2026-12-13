import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/programme/validate/route";
import { sampleRecords } from "@/data/sample-programme";
import { validateUpload } from "./validate-upload";

const csv = readFileSync("public/templates/programme-template.csv", "utf8");
const signal = new AbortController().signal;

afterEach(() => {
  vi.unstubAllGlobals();
});

function useValidationRoute() {
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    POST(new Request(new URL(url, "http://localhost"), init)),
  );
}

it("validates the downloadable template through the upload route", async () => {
  useValidationRoute();
  const result = await validateUpload(new File([csv], "template.csv"), signal);
  expect(result.success).toBe(true);
  expect(result.records).toEqual(sampleRecords);
});

it("keeps missing attendance and the associated warnings", async () => {
  useValidationRoute();
  const file = new File([csv.replace(",82,", ",,")], "missing.csv");
  const result = await validateUpload(file, signal);
  expect(result.records[0].attendance).toBeNull();
  expect(result.warnings.length).toBeGreaterThan(0);
});

it("returns structured validation errors for invalid headers", async () => {
  useValidationRoute();
  const result = await validateUpload(new File(["wrong\n123"], "bad.csv"), signal);
  expect(result.success).toBe(false);
  expect(result.errors.length).toBeGreaterThan(0);
});

it("rejects unsupported files before upload", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const result = await validateUpload(new File([csv], "template.txt"), signal);
  expect(result.errors[0]?.code).toBe("INVALID_FILE_TYPE");
  expect(fetch).not.toHaveBeenCalled();
});

it("rejects an unexpected response instead of reporting success", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ success: true }));
  await expect(validateUpload(new File([csv], "data.csv"), signal)).rejects.toThrow();
});
