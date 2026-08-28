import { ChartCard } from "@/components/analytics/charts/ChartCard";
import { LineSeriesChart } from "@/components/analytics/charts/LineSeriesChart";
import { CHART_VARIANT_CLASS } from "@/lib/chartColors";
import { formatChartDay, formatCompactNumber } from "@/lib/chartUtils";

function formatOrdersValue(value, opts) {
  return opts?.compact ? formatCompactNumber(value) : `${Math.round(value)} orders`;
}

function OrdersByDayTable({ data }) {
  return (
    <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-accent/40">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-muted">Date</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Orders</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.date} className="border-t border-border/70">
              <td className="px-3 py-2 text-foreground">{formatChartDay(row.date)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OrdersOverTimeChart({ ordersByDay }) {
  const data = ordersByDay.map((row) => ({ date: row.date, value: row.count }));
  const isEmpty = data.every((row) => row.value === 0);

  return (
    <ChartCard
      title="Orders over time"
      description="Orders placed per day"
      isEmpty={isEmpty}
      emptyMessage="No orders placed in this period."
      table={<OrdersByDayTable data={data} />}
    >
      <LineSeriesChart
        data={data}
        colorClass={CHART_VARIANT_CLASS.info}
        formatValue={formatOrdersValue}
        ariaLabel="Orders placed per day"
      />
    </ChartCard>
  );
}
