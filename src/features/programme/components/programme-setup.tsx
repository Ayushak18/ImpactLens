"use client";

import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Eye, EyeOff, Play } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { sampleObservations, sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { MAX_OBSERVATION_CHARACTERS as noteLimit } from "../schemas/field-observation.schema";
import { programmeFieldLimits, programmeSchema, type Programme } from "../schemas/programme.schema";
import type { ValidationWarning } from "@/features/data-processing/types/validation.types";
import type { ProgrammeRecord } from "../schemas/programme-record.schema";
import { initialSetup, setupReducer } from "../setup-state";
import { validateUpload } from "../validate-upload";
import { AnalysisError, requestAnalysis } from "@/features/analytics/request-analysis";
import { InsightsError, requestInsights } from "@/features/ai/request-insights";
import { AnalysisDashboard } from "@/features/analytics/components/analysis-dashboard";
import { CsvUpload, type UploadState } from "./csv-upload";

const labels = {
  organisation: "Organisation name",
  name: "Programme name",
  objective: "Programme objective",
  beneficiaries: "Beneficiaries",
} satisfies Record<keyof Programme, string>;

const fields = Object.keys(labels) as (keyof Programme)[];
const inputStyle = "w-full rounded-lg bg-muted px-3 py-2 outline-offset-2 focus:outline-2 focus:outline-ring aria-invalid:ring-1 aria-invalid:ring-destructive";

export function ProgrammeSetup({ children, landscape }: { children: ReactNode; landscape: ReactNode }) {
  const [state, dispatch] = useReducer(setupReducer, initialSetup);
  const dashboard = state.status === "dashboard" ? state.data : null;
  const sample = state.status === "dashboard" ? state.data.sample : state.sample;
  const pending = state.status === "analysing";
  const formPanel = useRef<HTMLDivElement>(null);
  const returningToForm = useRef(false);
  useEffect(() => {
    if (!dashboard && returningToForm.current) {
      returningToForm.current = false;
      formPanel.current?.focus();
    }
  }, [dashboard]);

  const analysis = useRef<AbortController | null>(null);
  useEffect(() => () => analysis.current?.abort(), []);

  const submitted = useRef<{ input: AnalysisInput; apiKey: string } | null>(null);
  const cooldown = useRef(0);

  async function loadInsights(input: AnalysisInput, apiKey: string, controller: AbortController) {
    try {
      const ai = await requestInsights(input, controller.signal, apiKey);
      if (!controller.signal.aborted) dispatch({ type: "insights", ai });
    } catch (cause) {
      if (controller.signal.aborted) return;
      const { message, retryAt, retryable } = cause instanceof InsightsError
        ? cause
        : new InsightsError("Could not reach the AI service. Check your connection.");
      cooldown.current = retryAt ?? 0;
      submitted.current = retryable ? { input, apiKey } : null;
      dispatch({ type: "insights", ai: { status: "unavailable", message, retryAt, retryable } });
    } finally {
      if (analysis.current === controller) analysis.current = null;
    }
  }

  function retryInsights() {
    if (!submitted.current || analysis.current || cooldown.current > Date.now()) return;
    const { input, apiKey } = submitted.current;
    submitted.current = null;
    const controller = new AbortController();
    analysis.current = controller;
    dispatch({ type: "insights", ai: { status: "loading" } });
    void loadInsights(input, apiKey, controller);
  }

  async function generate(input: AnalysisInput, apiKey: string) {
    // Block a second submit even before React renders the disabled button.
    if (state.status !== "editing" || analysis.current) return;
    const controller = new AbortController();
    analysis.current = controller;
    dispatch({ type: "submit" });
    try {
      const { programme, records, warnings } = input;
      const summary = await requestAnalysis(programme, records, controller.signal);
      if (controller.signal.aborted) return;
      dispatch({ type: "completed", data: { programme, summary, warnings } });

      if (apiKey) await loadInsights(input, apiKey, controller);
      else dispatch({ type: "insights", ai: { status: "skipped" } });
    } catch (cause) {
      if (!controller.signal.aborted) {
        dispatch({
          type: "failed",
          message: cause instanceof AnalysisError
            ? cause.message
            : "Could not generate analysis. Check your connection and try again.",
        });
      }
    } finally {
      if (analysis.current === controller) analysis.current = null;
    }
  }

  const formProps = {
    pending,
    onGenerate: generate,
    error: state.status === "editing" ? state.error : undefined,
    clearError: () => dispatch({ type: "clearError" }),
  };

  return (
    <>
      {dashboard && <AnalysisDashboard data={dashboard} onRetry={retryInsights} onEdit={() => {
        submitted.current = null;
        cooldown.current = 0;
        analysis.current?.abort();
        analysis.current = null;
        returningToForm.current = true;
        dispatch({ type: "edit" });
      }} />}
      <div hidden={!!dashboard}>
        {landscape}
        <AppHeader>
          <Button variant="outline" disabled={pending} onClick={() => dispatch({ type: "toggleSample" })}>
            {!sample && <Play size={16} aria-hidden />}
            {sample ? "Return to my draft" : "Try sample data"}
          </Button>
        </AppHeader>
        <main className="grid grid-cols-1 items-start gap-8 pb-52 lg:grid-cols-[4fr_5fr] lg:pb-12">
          <div className="pt-6 lg:pt-16">{children}</div>
          <div
            ref={formPanel}
            tabIndex={-1}
            role="region"
            aria-label={sample ? "Sample programme inputs" : "Programme inputs"}
            className="min-w-0 rounded-3xl bg-card p-5 shadow-xl shadow-slate-900/5 focus-visible:outline-2 focus-visible:outline-ring sm:p-8"
          >
            <div hidden={sample}>
              <ProgrammeForm {...formProps} sample={false} inactive={sample} />
            </div>
            {sample && <ProgrammeForm {...formProps} sample />}
          </div>
        </main>
      </div>
    </>
  );
}

type AnalysisInput = {
  programme: Programme;
  records: ProgrammeRecord[];
  fieldObservations: string;
  warnings: ValidationWarning[];
};

type FormProps = {
  sample: boolean;
  inactive?: boolean;
  pending: boolean;
  error?: string;
  clearError: () => void;
  onGenerate: (input: AnalysisInput, apiKey: string) => void;
};

function ProgrammeForm({ sample, inactive, pending, error, clearError, onGenerate }: FormProps) {
  const [programme, setProgramme] = useState<Programme>(sample ? sampleProgramme : {
    organisation: "", name: "", objective: "", beneficiaries: "",
  });
  const [notes, setNotes] = useState(sample
    ? sampleObservations.map(note => `${note.date} — ${note.text}`).join("\n\n")
    : "");
  const keyInput = useRef<HTMLInputElement>(null);
  const [showKey, setShowKey] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<keyof Programme, boolean>>>({});
  const [upload, setUpload] = useState<UploadState | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function selectFile(file: File | null) {
    clearError();
    request.current?.abort();
    if (!file) {
      setUpload(null);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setUpload({ file });
    try {
      const result = await validateUpload(file, controller.signal);
      if (!controller.signal.aborted) setUpload({ file, result });
    } catch {
      if (!controller.signal.aborted) setUpload({ file, failed: true });
    }
  }

  const validation = programmeSchema.safeParse(programme);
  const records = sample ? sampleRecords : upload?.result?.records;
  const ready = validation.success && !!records?.length;

  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (!ready || !records || inactive) return;
      const apiKey = keyInput.current?.value.trim() ?? "";
      if (keyInput.current) keyInput.current.value = "";
      setShowKey(false);
      onGenerate({ programme: validation.data, records, fieldObservations: notes, warnings: upload?.result?.warnings ?? [] }, apiKey);
    }}>
      <fieldset disabled={pending || inactive} className="min-w-0 space-y-5">
        {sample && <p className="rounded-lg bg-teal-50 p-3 text-sm text-primary">Sample data · Your draft is preserved. Sample edits reset when you return.</p>}
        <h2 className="text-2xl font-bold tracking-tight">Programme details</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map(field => {
            const invalid = touched[field] && validation.error?.issues.some(issue => issue.path[0] === field);
            const id = `${sample ? "sample" : "draft"}-${field}`;
            return (
              <div key={field} className={field === "objective" || field === "beneficiaries" ? "sm:col-span-2" : ""}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
                  <label htmlFor={id} className="font-semibold tracking-widest uppercase">{labels[field]}</label>
                  <span id={id + "-count"} className="text-muted-foreground tabular-nums">
                    {programme[field].length} / {programmeFieldLimits[field]}
                    <span className="sr-only"> characters</span>
                  </span>
                </div>
                <input
                  id={id}
                  maxLength={programmeFieldLimits[field]}
                  className={inputStyle}
                  required
                  value={programme[field]}
                  aria-invalid={!!invalid}
                  aria-describedby={invalid ? id + "-error " + id + "-count" : id + "-count"}
                  onChange={event => {
                    clearError();
                    setProgramme({ ...programme, [field]: event.target.value });
                  }}
                  onBlur={() => setTouched({ ...touched, [field]: true })}
                />
                {invalid && <p id={id + "-error"} className="mt-1 text-sm text-destructive">Enter the {labels[field].toLowerCase()}.</p>}
              </div>
            );
          })}
        </div>
        {sample ? (
          <p className="border-t border-border pt-4 font-medium">Sample monthly data · {sampleRecords.length} records</p>
        ) : <CsvUpload upload={upload} onSelect={selectFile} />}
        <label className="block">
          <span className="text-xl font-bold tracking-tight">Field observations</span> <span className="text-sm text-muted-foreground">Optional</span>
          <textarea
            rows={3}
            className={inputStyle + " mt-2"}
            placeholder="For example, teachers requested more reading materials."
            value={notes}
            maxLength={noteLimit}
            onChange={event => setNotes(event.target.value)}
          />
          <span className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
            Leave out personal beneficiary details.
            <span>{notes.length} / {noteLimit}</span>
          </span>
        </label>
        {!inactive && (
          <section className="space-y-2 border-t border-border pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label htmlFor="groq-key" className="font-semibold">Groq API key <span className="text-sm font-normal text-muted-foreground">Optional</span></label>
              <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer"
                className="text-sm font-medium text-primary underline">Get a key from Groq ↗</a>
            </div>
            <div className="relative">
              <input id="groq-key" ref={keyInput} type={showKey ? "text" : "password"}
                className={inputStyle + " pr-12"} placeholder="gsk_…" autoComplete="off"
                autoCapitalize="none" spellCheck={false} aria-describedby="groq-help" />
              <button type="button" className="absolute inset-y-0 right-0 px-3 text-primary"
                aria-label={showKey ? "Hide API key" : "Show API key"} onClick={() => setShowKey(!showKey)}>
                {showKey ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            <p id="groq-help" className="text-sm text-muted-foreground">
              Leave blank for the numerical dashboard. For AI insights, ImpactLens uses your key on
              its server to send programme details, calculated results and notes to Groq. This uses
              your quota. The key stays in memory only for this analysis and retries. Use fictional data only.
            </p>
          </section>
        )}
        <Button type="submit" disabled={!ready || pending} className="w-full text-base">
          {pending ? "Generating analysis…" : "Generate analysis"}
          <ArrowUpRight aria-hidden />
        </Button>
      </fieldset>
      <div aria-live="polite" className="mt-4">
        {pending && <p>Analysing monthly records…</p>}
        {error && <p className="text-destructive">{error}</p>}
      </div>
    </form>
  );
}
