import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleRecords } from "@/data/sample-programme";
import * as validation from "@/features/data-processing/services/validation.service";
import { POST } from "./route";

const url = "http://localhost/api/programme/validate";
const template = readFileSync("public/templates/programme-template.csv", "utf8");
const [header, firstRow, secondRow] = template.trimEnd().split(/\r?\n/);

function upload(data = template, name = "data.csv") {
  const form = new FormData();
  form.append("file", new File([data], name));
  return form;
}

async function submit(body: FormData, status: number) {
  const response = await POST(new Request(url, { method: "POST", body }));
  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toContain("application/json");
  return response.json();
}

async function expectFailure(body: FormData, status: number, code: string) {
  const result = await submit(body, status);
  expect(result).toMatchObject({
    success: false, records: [], errors: [{ severity: "error", code }], warnings: [],
  });
}

describe("POST /api/programme/validate", () => {
  afterEach(() => vi.restoreAllMocks());

  it("accepts a multipart upload and returns the normalised records", async () => {
    expect(await submit(upload(), 200)).toEqual({
      success: true, records: sampleRecords, errors: [], warnings: [],
    });
  });

  it("returns 200 with warnings when attendance is unavailable", async () => {
    const result = await submit(upload(template.replace(",78,", ",,")), 200);
    expect(result.success).toBe(true);
    expect(result.records[1].attendance).toBeNull();
    expect(result.warnings).toMatchObject([{ code: "MISSING_ATTENDANCE", row: 3 }]);
  });

  it.each([
    ["application/json", 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["multipart/form-data", 400, "INVALID_FORM_DATA"],
  ])("rejects malformed requests with content type %s", async (type, status, code) => {
    const request = new Request(url, {
      method: "POST", headers: { "Content-Type": type }, body: "{}",
    });
    const response = await POST(request);
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ success: false, errors: [{ code }] });
  });

  it("requires a file", async () => {
    await expectFailure(new FormData(), 400, "INVALID_FILE_FIELD");
  });

  it("rejects text in place of a file", async () => {
    const body = new FormData();
    body.append("file", template);
    await expectFailure(body, 400, "INVALID_FILE_FIELD");
  });

  it.each([
    ["file", "INVALID_FILE_FIELD"],
    ["other", "MULTIPLE_FILES"],
  ])("rejects an extra upload under %s", async (key, code) => {
    const form = upload();
    form.append(key, new File([template], "second.csv"));
    await expectFailure(form, 400, code);
  });

  it("checks file size independently of multipart overhead", async () => {
    const exact = template.padStart(1_048_576, " ");
    expect((await submit(upload(exact), 200)).records).toEqual(sampleRecords);
    await expectFailure(upload(exact + " "), 413, "FILE_TOO_LARGE");
  });

  it("rejects an unsupported extension", async () => {
    await expectFailure(upload(template, "report.xlsx"), 415, "INVALID_FILE_TYPE");
  });

  it("rejects an empty CSV", async () => {
    await expectFailure(upload(""), 422, "EMPTY_FILE");
  });

  it.each([
    {
      csv: [header, firstRow, '"unclosed'].join("\n"),
      error: { code: "MALFORMED_CSV", row: 3 },
    },
    {
      csv: [header, firstRow].map(line => line.slice(0, line.lastIndexOf(","))).join("\n"),
      error: { code: "MISSING_HEADER", field: "expenditure" },
    },
    {
      csv: `${header}, attendance\n${firstRow},82`,
      error: { code: "DUPLICATE_HEADER", field: "attendance" },
    },
    {
      csv: [header, firstRow, secondRow, firstRow].join("\n"),
      error: { code: "DUPLICATE_MONTH", month: "2026-09" },
    },
    {
      csv: template.replace("2026-10", "10/2026"),
      error: { code: "INVALID_MONTH", field: "month", row: 3 },
    },
  ])("blocks $error.code without returning partial records", async ({ csv, error }) => {
    expect(await submit(upload(csv), 422)).toMatchObject({
      success: false, records: [],
      errors: [{ ...error, severity: "error", message: expect.stringMatching(/\S/) }],
    });
  });

  it("returns a field-specific error without partial records", async () => {
    const body = upload(template.replace(",78,", ",150,"));
    expect(await submit(body, 422)).toMatchObject({
      success: false, records: [],
      errors: [{ code: "INVALID_ATTENDANCE", field: "attendance", row: 3 }],
    });
  });

  it("hides unexpected service errors", async () => {
    vi.spyOn(validation, "validateProgrammeFile").mockRejectedValueOnce(new Error("internal detail"));
    const result = await submit(upload(), 500);
    expect(result).toMatchObject({
      success: false, records: [], errors: [{ code: "INTERNAL_SERVER_ERROR" }],
    });
    expect(JSON.stringify(result)).not.toContain("internal detail");
  });
});
