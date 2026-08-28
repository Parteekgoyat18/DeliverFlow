import { ChartCard } from "@/components/analytics/charts/ChartCard";
import { LineSeriesChart } from "@/components/analytics/charts/LineSeriesChart";
import { CHART_VARIANT_CLASS } from "@/lib/chartColors";
import { formatChartDay, formatCompactCurrency } from "@/lib/chartUtils";
import { formatCurrency } from "@/lib/format";

function formatRevenueValue(value, opts) {
  return opts?.compact ? formatCompactCurrency(value) : formatCurrency(value);
}

function RevenueByDayTable({ data }) {
  return (
    <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-accent/40">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-muted">Date</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Revenue</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.date} className="border-t border-border/70">
              <td className="px-3 py-2 text-foreground">{formatChartDay(row.date)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">
                {formatCurrency(row.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RevenueOverTimeChart({ revenueByDay }) {
  const data = revenueByDay.map((row) => ({ date: row.date, value: row.revenue }));
  const isEmpty = data.every((row) => row.value === 0);

  return (
    <ChartCard
      title="Revenue over time"
      description="Payments collected per day"
      isEmpty={isEmpty}
      emptyMessage="No revenue collected in this period."
      table={<RevenueByDayTable data={data} />}
    >
      <LineSeriesChart
        data={data}
        colorClass={CHART_VARIANT_CLASS.success}
        formatValue={formatRevenueValue}
        ariaLabel="Revenue collected per day"
      />
    </ChartCard>
  );
}
