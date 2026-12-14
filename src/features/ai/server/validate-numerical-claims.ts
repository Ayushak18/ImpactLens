import type { AIAnalysisResult } from "../schemas/ai-response.schema";
import type { AIInput } from "./analysis-input";

type Metric = AIInput["metrics"][number];

function normalise(text: string) {
  return text.normalize("NFKC").toLowerCase()
    .replace(/(?<=\d),(?=\d)/g, "")
    .replace(/(?<=\d) (?=\d{3}\b)/g, "")
    .replace(/₹|\brs\.?\s*(?=\d)|\brupees?\b/g, "inr ").replace(/ +/g, " ");
}

// Compare a stated direction with the first and last reported values.
// Missing endpoints and a single observation cannot establish a change.
function matchesDirection(metric: Metric, direction: number) {
  return metric.valuesByMonth.length > 1 && metric.initial !== null && metric.current !== null &&
    Math.sign(metric.current - metric.initial) === direction;
}

function validCounts(text: string, metric: Metric, cited: boolean) {
  // An explicit warning against drawing this inference is not a count claim.
  text = text.replace(/\b(?:does not (?:mean|imply|prove)|no evidence (?:of|that)|cannot (?:infer|conclude)) (?:that )?(?:a )?(?:fewer|more|shrinking|smaller|larger|growing)\b/g, "");
  const decline = /\b(?:fewer (?:children|pupils|students|learners) (?:were |are |have been )?assessed|(?:shrinking|smaller|declining) (?:assessment |assessed )?sample)\b/;
  const increase = /\b(?:more (?:children|pupils|students|learners) (?:were |are |have been )?assessed|(?:growing|larger) (?:assessment |assessed )?sample)\b/;
  if (decline.test(text) && !(cited && matchesDirection(metric, -1))) return false;
  if (increase.test(text) && !(cited && matchesDirection(metric, 1))) return false;

  const subject = /\b(?:assessed count|(?:number of )?(?:children|students|learners) assessed|sample size|assessment count)\s+(?:has )?(fell|declined|decreased|shrank|rose|grew|increased)\b(?: from (\d+) to (\d+))?/g;
  for (const [, verb, start, end] of text.matchAll(subject)) {
    const direction = /rose|grew|increased/.test(verb) ? 1 : -1;
    if (!cited || !matchesDirection(metric, direction)) return false;
    if (start && (Number(start) !== metric.initial || Number(end) !== metric.current)) return false;
  }
  return true;
}

function validSpending(text: string, metric: Metric, total: number | null, cited: boolean) {
  const spending = /\b(?:expenditure|spending|spend)\b/.test(text);
  if (!spending && !/\binr\b/.test(text)) return true;

  const periodSum = /\b(?:total|cumulative|period-wide) (?:expenditure|spending|spend)\b|\b(?:expenditure|spending) (?:totalled|totaled)\b/.test(text);
  const change = /\b(?:expenditure|spending|spend)\s+(?:has )?(rose|grew|increased|fell|dropped|decreased|declined)\b(?: by)?(?: (\d+(?:\.\d+)?)\s*%)?/.exec(text);
  if (change) {
    const direction = /rose|grew|increased/.test(change[1]) ? 1 : -1;
    if (!cited || periodSum || !matchesDirection(metric, direction)) return false;
    if (change[2] && (metric.change === null || Number(change[2]) !== Math.abs(metric.change))) return false;
  }

  if (spending) {
    const range = /\b(?:expenditure|spending|spend) (?:[a-z]+ |\d+(?:\.\d+)?% )*from (?:inr )?(\d+(?:\.\d+)?)(?: inr)? to (?:inr )?(\d+(?:\.\d+)?)(?![\d%])/.exec(text);
    if (range && (!cited || Number(range[1]) !== metric.initial || Number(range[2]) !== metric.current)) return false;
    const endpoint = /\b(?:expenditure|spending|spend) (?:was|is|reached|(?:rose|fell|increased|decreased) to) (\d+(?:\.\d+)?)(?![\d%])/.exec(text);
    if (endpoint && (!cited || Number(endpoint[1]) !== (periodSum ? total : metric.current))) return false;
  }

  // A number present elsewhere in the input is not necessarily a valid endpoint.
  const amounts = /(?:\binr\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*inr\b)/g;
  for (const match of text.matchAll(amounts)) {
    const before = text.slice(0, match.index).trimEnd();
    const initial = /\b(?:from|initial|started at)$/.test(before);
    const endpoint = /\bto$/.test(before);
    const expected = initial ? metric.initial : endpoint ? metric.current : periodSum ? total : metric.current;
    if (!cited || Number(match[1] ?? match[2]) !== expected) return false;
  }
  return true;
}

// Targeted checks for the observed errors, not a general natural-language verifier.
export function hasSupportedNumericalClaims(result: AIAnalysisResult, input: AIInput): boolean {
  const counts = input.metrics.find(metric => metric.id === "metric_children_assessed");
  const spending = input.metrics.find(metric => metric.id === "metric_expenditure");
  if (!counts || !spending) return false;

  // Separate independent comparisons while preserving decimal points.
  const boundary = /[;!?\n]|\.(?!\d)|\b(?:and|while|but|whereas) (?=(?:total |monthly |cumulative )?(?:spending|expenditure|enrolment|attendance|coverage|assessment coverage|the assessed count)\b)/;
  const supported = (fields: string[], ids: string[]) => {
    return fields.every(field => normalise(field).split(boundary).every(sentence =>
      validCounts(sentence, counts, ids.includes(counts.id)) &&
      validSpending(sentence, spending, input.period.totalExpenditureINR, ids.includes(spending.id))
    ));
  };

  const sources = new Map(result.insights.map(item => [item.id, item.evidence_ids]));
  if (!supported([result.executive_summary], result.insights.flatMap(item => item.evidence_ids))) return false;
  for (const item of result.insights) {
    if (!supported([item.title, item.interpretation, item.limitation], item.evidence_ids)) return false;
  }
  for (const item of result.recommendations) {
    const ids = item.related_insight_ids.flatMap(id => sources.get(id) ?? []);
    if (!supported([item.title, item.action, item.reason], ids)) return false;
  }
  return result.data_gaps.every(gap => supported([gap.description, gap.impact], []));
}
