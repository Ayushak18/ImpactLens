import { ArrowDown, ArrowUp } from "lucide-react";
import { comparisonLabel, displayValue, type Metric } from "../metric-display";

const styles = {
  neutral: "bg-slate-100 text-slate-700",
  positive: "bg-emerald-100 text-emerald-900",
  negative: "bg-red-100 text-red-900",
  attention: "bg-amber-100 text-amber-900",
};

export function KpiCard({ metric, singleMonth }: { metric: Metric; singleMonth: boolean }) {
  const comparison = comparisonLabel(metric, singleMonth);
  const direction = "direction" in comparison ? comparison.direction : null;
  const Arrow = direction === "Up" ? ArrowUp : ArrowDown;

  return (
    <div className="flex flex-col px-1 sm:px-3">
      <dt className="grow text-xs font-semibold tracking-wider uppercase">{metric.name}</dt>
      <dd className="mt-2">
        <span className={metric.current === null ? "text-sm" : "text-xl font-bold tracking-tight md:text-2xl lg:text-4xl"}>
          {displayValue(metric.current, metric.unit)}
        </span>
        <span className={`mt-2 flex w-fit items-center gap-1 rounded-2xl px-2 py-1 text-xs font-semibold sm:text-sm ${styles[comparison.tone]}`}>
          {direction && <><Arrow aria-hidden className="size-4 shrink-0" /><span className="sr-only">{direction} </span></>}
          {comparison.text}
        </span>
      </dd>
    </div>
  );
}
