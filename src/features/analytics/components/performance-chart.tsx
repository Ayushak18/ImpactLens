import { formatMonth } from "@/features/programme/reporting-month";
import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartHistory } from "../chart-history";
import { displayValue, monthLabel, type Metric } from "../metric-display";

export function PerformanceChart({ metric }: { metric: Metric }) {
  const gradient = useId();
  const points = chartHistory(metric.history);
  const available = points.filter(point => point.value !== null);
  const formatTickMonth = (index: number) => monthLabel(formatMonth(index));

  if (!available.length) {
    return <p role="status">No values reported for {metric.name.toLowerCase()}.</p>;
  }
  if (points.length === 1) {
    return (
      <p role="status">
        {formatTickMonth(points[0].index)} · {displayValue(points[0].value, metric.unit)}.
        Only one month was reported.
      </p>
    );
  }

  const hasGaps = available.length !== points.length;
  const formatTick = (value: number) => {
    if (Math.abs(value) >= 1000) {
      const compact = value.toLocaleString("en-IN", { notation: "compact", maximumFractionDigits: 1 });
      return metric.unit === "currency" ? "₹" + compact : compact;
    }
    return displayValue(value, metric.unit);
  };

  return (
    <div>
      <div className="h-56 w-full min-w-0 sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 12, right: 10, bottom: 4, left: 0 }}
            title={metric.name + " by reporting month"}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="index"
              type="number"
              domain={["dataMin", "dataMax"]}
              ticks={points.map(point => point.index)}
              tickFormatter={formatTickMonth}
              tick={{ fontSize: 11, fill: "#475569" }}
              interval="preserveStartEnd"
              minTickGap={16}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              width={56}
              domain={metric.unit === "percent" ? [0, 100] : [0, "auto"]}
              allowDecimals={metric.unit !== "count"}
              tickFormatter={formatTick}
              tick={{ fontSize: 11, fill: "#475569" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              filterNull={false}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload;
                if (!active || !point) return null;
                return (
                  <div className="rounded-xl border border-border bg-card p-3 text-sm shadow-md">
                    <p>{formatTickMonth(point.index)}</p>
                    <strong>{point.reported ? displayValue(point.value, metric.unit) : "No report"}</strong>
                  </div>
                );
              }}
            />
            <Area
              type="linear"
              dataKey="value"
              name={metric.name}
              connectNulls={false}
              isAnimationActive={false}
              stroke="#0f766e"
              strokeWidth={2.5}
              fill={`url(#${gradient})`}
              dot={{ r: 3, fill: "#0f766e" }}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {hasGaps && <p className="text-sm text-muted-foreground">Missing months or values interrupt the line.</p>}
    </div>
  );
}
