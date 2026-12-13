import type { AnalysisPreview } from "@/features/analytics/request-analysis";

export function AnalysisResults({ summary }: { summary: AnalysisPreview }) {
  return (
    <section className="rounded-2xl bg-teal-950 p-5 text-white">
      <h2 className="text-xl font-bold">Analysis complete</h2>
      <p className="mt-1 text-sm text-teal-100">
        {summary.period.start} – {summary.period.end} · Latest reported month
      </p>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {summary.metrics.map(({ id, name, unit, current }) => (
          <div key={id}>
            <dt className="text-sm text-teal-100">{name}</dt>
            <dd className="text-lg font-semibold">
              {current === null ? "Unavailable" : (
                <>{unit === "currency" && "₹"}{current.toLocaleString("en-IN")}{unit === "percent" && "%"}</>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
