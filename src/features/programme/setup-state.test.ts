import { expect, it } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { generateAnalyticalSummary } from "@/features/analytics/services/analytics.service";
import { initialSetup, setupReducer } from "./setup-state";

const data = {
  programme: sampleProgramme,
  summary: generateAnalyticalSummary(sampleRecords),
  warnings: [{
    severity: "warning" as const,
    code: "EXTRA_SESSIONS",
    message: "Check additional sessions.",
    row: 4,
  }],
};

it.each([false, true])("returns to the original input mode after editing (sample=%s)", sample => {
  const editing = sample ? setupReducer(initialSetup, { type: "toggleSample" }) : initialSetup;
  const pending = setupReducer(editing, { type: "submit" });
  const dashboard = setupReducer(pending, { type: "completed", data });
  expect(dashboard).toEqual({ status: "dashboard", data: { ...data, sample, ai: { status: "loading" } } });
  expect(setupReducer(dashboard, { type: "edit" })).toEqual(editing);
});

it("blocks mode changes and duplicate submissions while analysing", () => {
  const pending = setupReducer(initialSetup, { type: "submit" });
  expect(setupReducer(pending, { type: "toggleSample" })).toBe(pending);
  expect(setupReducer(pending, { type: "submit" })).toBe(pending);
});

it("clears errors on retry, input correction or a mode change", () => {
  const pending = setupReducer(initialSetup, { type: "submit" });
  const failed = setupReducer(pending, { type: "failed", message: "Try again" });
  expect(failed).toEqual({ ...initialSetup, error: "Try again" });
  expect(setupReducer(failed, { type: "submit" })).toEqual(pending);
  expect(setupReducer(failed, { type: "clearError" })).toEqual(initialSetup);
  expect(setupReducer(failed, { type: "toggleSample" })).toEqual({ status: "editing", sample: true });
});

it("ignores results outside an active request", () => {
  expect(setupReducer(initialSetup, { type: "completed", data })).toBe(initialSetup);
  const pending = setupReducer(initialSetup, { type: "submit" });
  const dashboard = setupReducer(pending, { type: "completed", data });
  expect(setupReducer(dashboard, { type: "failed", message: "Late error" })).toBe(dashboard);
});

it("keeps numerical results available on AI failure and ignores late updates after editing", () => {
  const pending = setupReducer(initialSetup, { type: "submit" });
  const dashboard = setupReducer(pending, { type: "completed", data });
  const action = { type: "insights", ai: { status: "unavailable" } } as const;
  const unavailable = setupReducer(dashboard, action);
  expect(unavailable).toEqual({ status: "dashboard", data: { ...data, sample: false, ai: action.ai } });
  const editing = setupReducer(dashboard, { type: "edit" });
  expect(setupReducer(editing, action)).toBe(editing);
});
