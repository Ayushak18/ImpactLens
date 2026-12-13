import { useRef } from "react";
import { Download, Upload } from "lucide-react";
import type { ValidationResult } from "@/features/data-processing/types/validation.types";

export type UploadState = {
  file: File;
  result?: ValidationResult;
  failed?: boolean;
};

type Props = {
  upload: UploadState | null;
  onSelect: (file: File | null) => void;
};

export function CsvUpload({ upload, onSelect }: Props) {
  const result = upload?.result;
  const fileInput = useRef<HTMLInputElement>(null);

  function replaceSelection(file: File | null) {
    fileInput.current?.focus();
    onSelect(file);
  }
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">Monthly data</h2>
        <a className="flex items-center gap-2 text-sm font-medium text-primary underline" href="/templates/programme-template.csv" download>
          <Download size={16} aria-hidden /> CSV template
        </a>
      </div>
      <p className="text-sm text-muted-foreground">Keep the template headings and use one row per month (YYYY-MM).</p>
      <label className="relative flex flex-col items-center rounded-xl border border-dashed border-primary bg-teal-50 p-4 text-sm focus-within:ring-2 focus-within:ring-ring">
        <Upload size={22} className="mb-1 text-primary" aria-hidden />
        <span>Drop CSV here or <span className="font-semibold text-primary underline">browse</span></span>
        <span className="text-muted-foreground">Up to 1 MB</span>
        <input
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelect(file);
            event.target.value = "";
          }}
        />
      </label>
      <div aria-live="polite" className="space-y-2 text-sm">
        {upload && (
          <div className="flex items-center justify-between gap-3">
            <span className="break-all">{upload.file.name} ({Math.ceil(upload.file.size / 1024)} KB)</span>
            <button type="button" className="text-primary underline" onClick={() => replaceSelection(null)}>Remove</button>
          </div>
        )}
        {upload && !result && (upload.failed ? (
          <p className="text-destructive">Could not validate this file. <button type="button" className="underline" onClick={() => replaceSelection(upload.file)}>Retry</button></p>
        ) : <p>Checking CSV…</p>)}
        {result?.success && <p className="text-success">CSV validated · {result.records.length} monthly {result.records.length === 1 ? "record" : "records"}</p>}
        {result && [result.errors, result.warnings].map((issues, group) => issues.length > 0 && (
          <div key={group} className={group ? "text-warning" : "text-destructive"}>
            <strong>{group ? "Warnings" : "Errors"} ({issues.length})</strong>
            <ul className="max-h-40 list-disc overflow-auto pl-5 wrap-anywhere">
              {issues.map((issue, index) => (
                <li key={index}>{issue.row && `Row ${issue.row} · `}{issue.field && `${issue.field}: `}{issue.message}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
