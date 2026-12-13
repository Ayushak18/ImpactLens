import type { ValidationWarning } from "@/features/data-processing/types/validation.types";
import type { DashboardSummary } from "../request-analysis";
import { monthLabel } from "../metric-display";

type Gap = DashboardSummary["dataGaps"][number];

const headings = {
  missing_data: "Missing values and reports",
  unavailable_calculation: "What could not be calculated",
  limited_evidence: "What to consider when reading the results",
  model_limitation: "What programme totals cannot show",
} satisfies Record<Gap["category"], string>;

type Props = {
  gaps: Gap[];
  metrics: DashboardSummary["metrics"];
  warnings: ValidationWarning[];
};

export function DataLimitations({ gaps, metrics, warnings }: Props) {
  return (
    <section aria-label="Data quality" className="divide-y divide-border rounded-xl border border-border bg-card">
      <details className="p-4">
        <summary className="cursor-pointer font-semibold">Data gaps and limitations ({gaps.length})</summary>
        {!gaps.length && <p className="mt-3">No data gaps or limitations reported.</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          {Object.entries(headings).map(([category, heading]) => {
            const items = gaps.filter(gap => gap.category === category);
            if (!items.length) return null;
            return (
              <section key={category} className="mt-4 min-w-0">
                <h3 className="font-semibold text-primary">{heading}</h3>
                <ul className="mt-2 max-h-80 divide-y divide-border overflow-auto text-sm">
                  {items.map(gap => {
                    const affected = metrics.filter(metric => gap.relatedMetricIds.includes(metric.id));
                    return (
                      <li key={gap.id} className="py-3">
                        <h4 className="font-semibold">{gap.title}</h4>
                        <p className="mt-1">{gap.description}</p>
                        {affected.length > 0 && (
                          <p className="mt-1 text-muted-foreground">
                            Affects {affected.length === metrics.length ? "all metrics" : affected.map(metric => metric.name).join(", ")}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </details>
      {warnings.length > 0 && (
        <details className="p-4">
          <summary className="cursor-pointer font-semibold text-warning">CSV warnings ({warnings.length})</summary>
          <p className="my-2 text-sm">Analysis completed. Check these entries in your original CSV before using the results.</p>
          <ul className="max-h-72 divide-y divide-border overflow-auto text-sm">
            {warnings.map((warning, index) => (
              <li key={index} className="py-2">
                {warning.row && (
                  <strong>
                    CSV row {warning.row}{warning.month && ` · ${monthLabel(warning.month)}`}
                    {warning.field && ` · ${warning.field}`} — {" "}
                  </strong>
                )}
                {warning.message}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
