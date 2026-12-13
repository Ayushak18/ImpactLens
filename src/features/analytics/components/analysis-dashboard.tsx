import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import type { ValidationWarning } from "@/features/data-processing/types/validation.types";
import type { Programme } from "@/features/programme/schemas/programme.schema";
import type { DashboardSummary } from "../request-analysis";

export type DashboardData = {
  programme: Programme;
  summary: DashboardSummary;
  sample: boolean;
  warnings: ValidationWarning[];
};

type Metric = DashboardSummary["metrics"][number];

function displayValue(value: number | null, unit: Metric["unit"]) {
  if (value === null) return "Unavailable";
  const number = value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (unit === "currency") return "₹" + number;
  return unit === "percent" ? number + "%" : number;
}

function monthLabel(month: string) {
  return new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", {
    month: "short", year: "numeric", timeZone: "UTC",
  });
}

function MonthlyHistory({ metrics }: { metrics: Metric[] }) {
  const [selected, setSelected] = useState(metrics[0].id);
  const metric = metrics.find(item => item.id === selected) ?? metrics[0];
  return (
    <section className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-7">
      <h2 className="text-xl font-bold">Monthly performance</h2>
      <select
        aria-label="Performance metric"
        className="my-3 max-w-full rounded-lg bg-muted p-2 font-medium"
        value={selected}
        onChange={event => setSelected(event.target.value)}
      >
        {metrics.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <div className="max-h-56 overflow-auto">
        <table className="w-full text-left tabular-nums">
          <thead className="sticky top-0 bg-card text-sm text-muted-foreground">
            <tr><th scope="col">Reported month</th><th scope="col" className="text-right">{metric.name}</th></tr>
          </thead>
          <tbody>
            {metric.history.map(({ month, value }) => (
              <tr key={month} className="border-t border-border">
                <th scope="row" className="py-2 font-normal">{monthLabel(month)}</th>
                <td className="text-right">{displayValue(value, metric.unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AnalysisDashboard({ data, onEdit }: { data: DashboardData; onEdit: () => void }) {
  const { programme, sample, summary, warnings } = data;
  const { period, metrics, alerts, dataGaps } = summary;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  return (
    <>
      <AppHeader>
        <Button onClick={onEdit}><ArrowLeft aria-hidden /> Edit inputs</Button>
      </AppHeader>
      <main className="space-y-5 border-t border-border pt-7 pb-12 wrap-anywhere">
        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
          <span className="tracking-widest uppercase">{programme.organisation}</span>
          {sample && <span className="rounded-full bg-teal-100 px-3 py-1 text-teal-900">Sample data</span>}
          <span className="sm:ml-auto">
            {monthLabel(period.start)}{period.end !== period.start && " – " + monthLabel(period.end)}
          </span>
        </div>
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none sm:text-5xl">
          {programme.name}
        </h1>
        <details>
          <summary className="cursor-pointer font-medium text-primary">Programme details</summary>
          <p className="mt-2"><strong>Objective</strong> · {programme.objective}</p>
          <p><strong>Beneficiaries</strong> · {programme.beneficiaries}</p>
        </details>
        <section aria-label="Latest reported values">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Latest values · {monthLabel(period.end)}</h2>
          {[metrics.slice(0, 4), metrics.slice(4)].map((group, row) => (
            <dl key={row} className={`grid grid-cols-2 gap-y-5 px-4 py-5 sm:grid-cols-4 ${row === 0 ? "rounded-2xl bg-teal-900 text-white" : ""}`}>
              {group.map(({ id, name, current, unit }) => (
                <div key={id} className="px-2 sm:px-4">
                  <dt className="text-xs font-semibold tracking-wider uppercase">{name}</dt>
                  <dd className={current === null ? "mt-2" : "mt-2 text-2xl font-bold tracking-tight lg:text-4xl"}>
                    {displayValue(current, unit)}
                  </dd>
                </div>
              ))}
            </dl>
          ))}
        </section>
        <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
          <MonthlyHistory metrics={metrics} />
          <section className={`rounded-3xl p-6 ${alerts.length ? "bg-amber-50" : "bg-muted"}`}>
            <h2 className="text-xl font-bold">Needs attention</h2>
            {!alerts.length && <p className="mt-3">No review alerts for these records.</p>}
            <ul className="divide-y divide-amber-900/15">
              {alerts.map(alert => (
                <li key={alert.id} className="py-3">
                  <h3 className="font-semibold">{alert.title}</h3>
                  <p className="text-sm">{alert.description}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <details className="rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer font-semibold">Data gaps and limitations ({dataGaps.length}) · CSV warnings ({warnings.length})</summary>
          {!dataGaps.length && !warnings.length && <p>No limitations or warnings reported.</p>}
          {dataGaps.map(gap => <p key={gap.id} className="mt-3"><strong>{gap.title}</strong> · {gap.description}</p>)}
          {warnings.map((warning, index) => (
            <p key={index} className="mt-2 text-warning">
              {warning.row && `CSV row ${warning.row} · `}{warning.field && `${warning.field} · `}{warning.message}
            </p>
          ))}
        </details>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 font-semibold"><Sparkles aria-hidden className="size-5 text-insight" /> AI insights</h2>
          <p className="mt-1 text-sm text-muted-foreground">Executive summary, insights and recommended actions are currently unavailable.</p>
        </section>
      </main>
    </>
  );
}
