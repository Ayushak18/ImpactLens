"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { sampleObservations, sampleProgramme, sampleRecords } from "@/data/sample-programme";
import { programmeSchema, type Programme } from "../schemas/programme.schema";
import { validateUpload } from "../validate-upload";
import { CsvUpload, type UploadState } from "./csv-upload";

const labels = {
  organisation: "Organisation name",
  name: "Programme name",
  objective: "Programme objective",
  beneficiaries: "Beneficiaries",
} satisfies Record<keyof Programme, string>;

const fields = Object.keys(labels) as (keyof Programme)[];
const noteLimit = 2000;
const inputStyle = "w-full rounded-lg bg-muted px-3 py-2 outline-offset-2 focus:outline-2 focus:outline-ring aria-invalid:ring-1 aria-invalid:ring-destructive";

export function ProgrammeSetup({ children }: { children: ReactNode }) {
  const [sample, setSample] = useState(false);
  return (
    <>
      <AppHeader>
        <Button variant="outline" onClick={() => setSample(!sample)}>
          {!sample && <Play size={16} aria-hidden />}
          {sample ? "Return to my draft" : "Try sample data"}
        </Button>
      </AppHeader>
      <main className="grid grid-cols-1 items-start gap-8 pb-52 lg:grid-cols-[4fr_5fr] lg:pb-12">
        <div className="pt-6 lg:pt-16">{children}</div>
        <div className="min-w-0 rounded-3xl bg-card p-5 shadow-xl shadow-slate-900/5 sm:p-8">
          <div hidden={sample}><ProgrammeForm sample={false} /></div>
          {sample && <ProgrammeForm sample />}
        </div>
      </main>
    </>
  );
}

function ProgrammeForm({ sample }: { sample: boolean }) {
  const [programme, setProgramme] = useState<Programme>(sample ? sampleProgramme : {
    organisation: "", name: "", objective: "", beneficiaries: "",
  });
  const [notes, setNotes] = useState(sample
    ? sampleObservations.map(note => `${note.date} — ${note.text}`).join("\n\n")
    : "");
  const [touched, setTouched] = useState<Partial<Record<keyof Programme, boolean>>>({});
  const [upload, setUpload] = useState<UploadState | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function selectFile(file: File | null) {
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
  return (
    <form className="space-y-5" onSubmit={event => event.preventDefault()}>
      {sample && <p className="rounded-lg bg-teal-50 p-3 text-sm text-primary">Sample data · Your draft is preserved. Sample edits reset when you return.</p>}
      <h2 className="text-2xl font-bold tracking-tight">Programme details</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map(field => {
          const invalid = touched[field] && validation.error?.issues.some(issue => issue.path[0] === field);
          const id = `${sample ? "sample" : "draft"}-${field}`;
          return (
            <div key={field} className={field === "objective" || field === "beneficiaries" ? "sm:col-span-2" : ""}>
              <label htmlFor={id} className="mb-1 block text-xs font-semibold tracking-widest uppercase">{labels[field]}</label>
              <input
                id={id}
                className={inputStyle}
                required
                value={programme[field]}
                aria-invalid={!!invalid}
                aria-describedby={invalid ? id + "-error" : undefined}
                onChange={event => setProgramme({ ...programme, [field]: event.target.value })}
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
      <p role="status" className="text-sm font-medium text-primary">
        {validation.success && records?.length ? "Programme data ready for analysis." : "Complete the programme details and provide a valid CSV."}
      </p>
    </form>
  );
}
