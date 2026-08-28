"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/format";

const VIEW_WIDTH = 260;
const VIEW_HEIGHT = 80;
const PADDING_Y = 8;

// The dashboard's own fetch has no day-by-day revenue series (that lives
// behind /analytics, a separate permission-gated endpoint) — this mini
// chart is real data, just not a time series: today's payment mix from
// paymentSummary, plotted left to right in a fixed, labeled order so it
// never reads as a fabricated trend line.
const POINTS = [
  { key: "todaysOnlinePayments", label: "Online" },
  { key: "todaysCod", label: "COD" },
  { key: "pendingCod", label: "Pending" },
  { key: "failedPayments", label: "Failed" },
  { key: "totalCollected", label: "Collected" },
];

export function RevenueOverviewCard({ metrics, paymentSummary }) {
  const values = POINTS.map((point) => paymentSummary[point.key]?.amount ?? 0);
  const maxValue = Math.max(...values, 1);

  const xFor = (index) => (index / (POINTS.length - 1)) * VIEW_WIDTH;
  const yFor = (value) =>
    VIEW_HEIGHT - PADDING_Y - (value / maxValue) * (VIEW_HEIGHT - PADDING_Y * 2);

  const linePath = values
    .map((value, index) => `${index === 0 ? "M" : "L"} ${xFor(index)} ${yFor(value)}`)
    .join(" ");
  const areaPath = `${linePath} L ${VIEW_WIDTH} ${VIEW_HEIGHT} L 0 ${VIEW_HEIGHT} Z`;

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-1 flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">Revenue Overview</h2>
        <Link
          href="/payments"
          className="shrink-0 text-xs font-medium text-muted hover:text-primary hover:underline"
        >
          View payments →
        </Link>
      </div>
      <p className="text-xs text-muted">Today</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
        {formatCurrency(metrics.todaysRevenue)}
      </p>

      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className="mt-4 h-20 w-full text-success"
        role="img"
        aria-label="Today's payment mix"
      >
        <path d={areaPath} fill="currentColor" fillOpacity={0.1} stroke="none" />
        <path
          d={linePath}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {values.map((value, index) => (
          <circle
            key={POINTS[index].key}
            cx={xFor(index)}
            cy={yFor(value)}
            r={2.5}
            fill="currentColor"
          />
        ))}
      </svg>
      <div className="mt-2 flex justify-between text-[10px] text-muted">
        {POINTS.map((point) => (
          <span key={point.key}>{point.label}</span>
        ))}
      </div>
    </Card>
  );
}
