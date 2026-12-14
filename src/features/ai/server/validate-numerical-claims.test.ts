import { expect, it, vi } from "vitest";
import { sampleProgramme, sampleRecords } from "@/data/sample-programme";
import type { AIAnalysisResult } from "../schemas/ai-response.schema";
import { prepareAIInput } from "./analysis-input";
import { hasSupportedNumericalClaims } from "./validate-numerical-claims";

vi.mock("server-only", () => ({}));

function prepare(records = sampleRecords) {
  const prepared = prepareAIInput({ programme: sampleProgramme, records });
  if (!prepared.success) throw new Error("Invalid fixture");
  return prepared.input;
}

const input = prepare();
const counts = "metric_children_assessed";
const spending = "metric_expenditure";
const [sep, oct, nov] = sampleRecords;

function finding(statement: string, id: string): AIAnalysisResult {
  return {
    executive_summary: "Programme review",
    insights: [{
      id: "finding", title: "Review", category: "neutral", evidence_ids: [id],
      interpretation: statement, limitation: "Causes remain unknown.",
    }],
    recommendations: [], data_gaps: [],
  };
}

it.each([
  ["Expenditure rose 18.75% to INR 95,000.", true],
  ["Total spending was ₹2,60,000.", true],
  ["Monthly spending rose from 80,000 INR to 95,000 INR.", true],
  ["Expenditure rose 18.8% to INR 95,000.", false],
  ["Expenditure rose 18.75% to INR 260 000.", false],
  ["Monthly expenditure increased to ₹2,60,000.", false],
  ["Spending rose from 80000 to 260000.", false],
  ["Total expenditure was INR 95,000.", false],
  ["Spending fell to INR 95,000.", false],
  ["Monthly spending rose from INR 85,000 to INR 95,000.", false],
] as const)("checks spending context in %s", (text, valid) => {
  expect(hasSupportedNumericalClaims(finding(text, spending), input)).toBe(valid);
});

it("rejects unavailable totals and accepts an actual zero", () => {
  const missing = prepare([sep, nov]);
  expect(hasSupportedNumericalClaims(finding("Total expenditure was INR 0.", spending), missing)).toBe(false);
  const zero = prepare([sep, oct, { ...nov, expenditure: 0 }]);
  expect(hasSupportedNumericalClaims(finding("Spending fell to ₹0.", spending), zero)).toBe(true);
});

it("checks direction against the count rather than coverage, including genuine declines", () => {
  const claim = finding("Fewer children were assessed.", counts);
  expect(hasSupportedNumericalClaims(claim, input)).toBe(false);
  expect(hasSupportedNumericalClaims(claim, prepare([sep, oct, { ...nov, assessed: 150 }]))).toBe(true);
  expect(hasSupportedNumericalClaims(claim, prepare([sep, oct, { ...nov, assessed: null }]))).toBe(false);
  expect(hasSupportedNumericalClaims(claim, prepare([sep]))).toBe(false);
});

it("checks both endpoints and requires the count source", () => {
  const claim = "The assessed count rose from 180 to 195.";
  expect(hasSupportedNumericalClaims(finding(claim, counts), input)).toBe(true);
  expect(hasSupportedNumericalClaims(finding(claim, "metric_assessment_coverage"), input)).toBe(false);
  expect(hasSupportedNumericalClaims(finding("The assessed count rose from 180 to 200.", counts), input)).toBe(false);
});

it("checks recommendation reasons against linked findings only", () => {
  const result = finding("Review spending.", spending);
  result.insights.push({ ...finding("Review assessment.", counts).insights[0], id: "other" });
  result.recommendations.push({
    id: "action", title: "Review", action: "Check invoices.", priority: "medium",
    related_insight_ids: ["other"], reason: "Spending rose to INR 95,000.",
  });
  expect(hasSupportedNumericalClaims(result, input)).toBe(false);
  result.recommendations[0].related_insight_ids = ["finding"];
  expect(hasSupportedNumericalClaims(result, input)).toBe(true);
  result.recommendations[0].reason = "Spending rose to INR 260,000.";
  expect(hasSupportedNumericalClaims(result, input)).toBe(false);
});

it.each([
  "Coverage declined but this does not mean fewer children were assessed.",
  "There is no evidence of a shrinking sample.",
])("allows an explicit caution about coverage: %s", text => {
  expect(hasSupportedNumericalClaims(finding(text, "metric_assessment_coverage"), input)).toBe(true);
});

it.each([
  "Enrolment rose from 200 to 260 while spending rose by 18.75%.",
  "Monthly spending was ₹95,000 and total expenditure was ₹2,60,000.",
])("separates comparisons in %s", text => {
  expect(hasSupportedNumericalClaims(finding(text, spending), input)).toBe(true);
});
