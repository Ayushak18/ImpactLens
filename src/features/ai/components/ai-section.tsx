import { Button } from "@/components/ui/button";
import { useEffect, useId, useState } from "react";
import { Sparkles } from "lucide-react";
import type { Evidence } from "@/features/analytics/types/analytics.types";
import { displayValue, monthLabel } from "@/features/analytics/metric-display";
import type { AIAnalysisResult } from "../schemas/ai-response.schema";

// The ready state is for validated results only. Raw model output stays outside the UI.
export type AISectionState =
  | { status: "loading" }
  | { status: "skipped" }
  | { status: "unavailable"; message?: string; retryAt?: number; retryable?: boolean }
  | {
      status: "ready";
      evidence: ReadonlyMap<string, Evidence>;
      result: AIAnalysisResult;
    };

type Ready = Extract<AISectionState, { status: "ready" }>;

function EvidenceDetails({ source }: { source: Evidence }) {
  switch (source.type) {
    case "metric":
      return (
        <>
          <strong>{source.data.name}</strong>
          <ul className="max-h-40 overflow-auto tabular-nums">
            {source.data.history.map(point => (
              <li key={point.month}>
                {monthLabel(point.month)} · {displayValue(point.value, source.data.unit)}
              </li>
            ))}
          </ul>
        </>
      );
    case "observation":
      return (
        <>
          <strong>Field observation{source.data.date && ` · ${source.data.date}`}</strong>
          <blockquote className="whitespace-pre-wrap">{source.data.text}</blockquote>
        </>
      );
    case "alert":
    case "data_gap":
      return <><strong>{source.data.title}</strong><p>{source.data.description}</p></>;
  }
}

const categories = {
  positive: "Positive",
  concern: "Concern",
  neutral: "Neutral",
  insufficient_data: "Insufficient data",
};

function Findings({ result, evidence }: Ready) {
  const prefix = useId();
  const insights = new Map(result.insights.map((item, i) => [
    item.id, { title: item.title, anchor: `${prefix}-insight-${i}` },
  ]));

  // Never show a partial interpretation if its supporting references were lost.
  if (
    insights.size !== result.insights.length ||
    result.insights.some(item => !item.evidence_ids.length || item.evidence_ids.some(id => !evidence.has(id))) ||
    result.recommendations.some(item => !item.related_insight_ids.length || item.related_insight_ids.some(id => !insights.has(id))) ||
    result.data_gaps.some(item => evidence.get(item.evidence_id)?.type !== "data_gap")
  ) {
    return <p role="status">AI insights are unavailable because supporting evidence could not be verified.</p>;
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">AI-generated interpretation · Review the evidence before taking action.</p>
      <section>
        <h3 className="font-semibold">Executive summary</h3>
        <p>{result.executive_summary}</p>
      </section>
      {result.insights.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-semibold">Insights</h3>
          {result.insights.map(item => (
            <article key={item.id} id={insights.get(item.id)?.anchor} tabIndex={-1}
              className="space-y-2 rounded-xl bg-violet-50 p-4">
              <p className="text-sm font-medium text-insight">{categories[item.category]}</p>
              <h4 className="font-semibold">{item.title}</h4>
              <p>{item.interpretation}</p>
              <p className="text-sm"><strong>Limitation</strong> · {item.limitation}</p>
              <details className="text-sm">
                <summary className="cursor-pointer font-medium text-primary">Supporting evidence ({item.evidence_ids.length})</summary>
                <ul className="mt-2 space-y-3 rounded-lg bg-card p-3">
                  {item.evidence_ids.map(id => (
                    <li key={id}><EvidenceDetails source={evidence.get(id)!} /></li>
                  ))}
                </ul>
              </details>
            </article>
          ))}
        </section>
      )}
      {result.recommendations.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-semibold">Recommended actions</h3>
          {result.recommendations.map(item => (
            <article key={item.id} className="space-y-2 rounded-xl border border-border p-4">
              <p className="text-sm">Suggested priority · {item.priority}</p>
              <h4 className="font-semibold">{item.title}</h4>
              <p>{item.action}</p>
              <p className="text-sm"><strong>Reason</strong> · {item.reason}</p>
              <ul className="text-sm">
                {item.related_insight_ids.map(id => {
                  const link = insights.get(id)!;
                  return <li key={id}><a className="text-primary underline" href={`#${link.anchor}`}>Review insight · {link.title}</a></li>;
                })}
              </ul>
            </article>
          ))}
        </section>
      )}
      {result.data_gaps.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">Analysis limitations</summary>
          {result.data_gaps.map(gap => (
            <div key={gap.evidence_id} className="mt-3 text-sm">
              <EvidenceDetails source={evidence.get(gap.evidence_id)!} />
              <p className="mt-1">AI interpretation · {gap.description} {gap.impact}</p>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

function RetryButton({ retryAt = 0, onRetry }: { retryAt?: number; onRetry: () => void }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [retryAt]);

  return (
    <Button variant="outline" disabled={remaining > 0} onClick={onRetry}>
      {remaining ? `Retry in ${remaining}s` : "Retry AI insights"}
    </Button>
  );
}

export function AISection({ state, onRetry }: { state: AISectionState; onRetry?: () => void }) {
  return (
    <section className="space-y-2 rounded-xl border border-border bg-card p-4" aria-label="AI insights">
      <h2 aria-live="polite" className="flex flex-wrap items-center gap-2 font-semibold">
        <Sparkles aria-hidden className="size-5 text-insight" /> AI insights
        {state.status === "ready" && <span className="sr-only">Results ready</span>}
        {state.status === "unavailable" && (
          <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">Unavailable</span>
        )}
      </h2>
      {state.status === "ready" ? <Findings {...state} /> : (
        <p role="status" className="text-sm text-muted-foreground">
          {state.status === "skipped" && "No key supplied. Select Edit inputs to add your Groq API key and generate AI insights."}
          {state.status === "loading" && "Preparing insights and recommendations. You can continue exploring the dashboard."}
          {state.status === "unavailable" && <>{state.message} The numerical dashboard is available without AI insights or recommendations.</>}
        </p>
      )}
      {state.status === "unavailable" && state.retryable && onRetry && (
        <RetryButton retryAt={state.retryAt} onRetry={onRetry} />
      )}
    </section>
  );
}
