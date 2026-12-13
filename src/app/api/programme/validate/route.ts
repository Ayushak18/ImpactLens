import { validateProgrammeFile } from "@/features/data-processing/services/validation.service";
import type { ValidationResult } from "@/features/data-processing/types/validation.types";

function errorResponse(status: number, code: string, message: string) {
  const result: ValidationResult = {
    success: false,
    records: [],
    errors: [{ severity: "error", code, message }],
    warnings: [],
  };
  return Response.json(result, { status });
}

function getResponseStatus(result: ValidationResult): number {
  if (result.success) return 200;
  if (result.errors.some((error) => error.code === "FILE_TOO_LARGE")) return 413;
  if (result.errors.some((error) => error.code === "INVALID_FILE_TYPE")) return 415;
  if (result.errors.some((error) => error.code === "FILE_READ_ERROR")) return 400;
  return 422;
}

export async function POST(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim();
  if (mediaType?.toLowerCase() !== "multipart/form-data") {
    return errorResponse(415, "UNSUPPORTED_MEDIA_TYPE", "Use multipart/form-data to upload a CSV file.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, "INVALID_FORM_DATA", "Unable to read the multipart form.");
  }

  const files = form.getAll("file");
  const file = files[0];
  if (files.length !== 1 || !(file instanceof File)) {
    return errorResponse(400, "INVALID_FILE_FIELD", 'Provide exactly one CSV file in the "file" field.');
  }
  for (const [key, value] of form) {
    if (key !== "file" && value instanceof File) {
      return errorResponse(400, "MULTIPLE_FILES", "Upload only one CSV file.");
    }
  }

  try {
    const result = await validateProgrammeFile(file);
    return Response.json(result, { status: getResponseStatus(result) });
  } catch {
    return errorResponse(
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred while processing the file.",
    );
  }
}
