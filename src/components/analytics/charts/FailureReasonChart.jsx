"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChartCard } from "@/components/analytics/charts/ChartCard";
import { CHART_VARIANT_CLASS } from "@/lib/chartColors";
import { DELIVERY_ATTEMPT_REASON_LABELS } from "@/lib/deliveryAttempt";

const VIEW_WIDTH = 640;
const PADDING = { top: 8, right: 56, bottom: 8, left: 160 };
const ROW_HEIGHT = 22;
const ROW_GAP = 12;
const ROW_BAND = ROW_HEIGHT + ROW_GAP;
const BAR_RADIUS = 4;

// Entrance draw-in for the bars — same technique and time budget as
// StatusDistributionChart's bars (chart bucket: 800-1200ms total).
const BAR_ANIMATION_DURATION = 0.9;
const MAX_BAR_ANIMATION_TOTAL = 1.2;

function barAnimationDelay(index, count) {
  if (count <= 1) return 0;
  const maxDelay = (MAX_BAR_ANIMATION_TOTAL - BAR_ANIMATION_DURATION) / (count - 1);
  return index * Math.min(0.08, maxDelay);
}

// Horizontal bar: rounded at the data-end (right), square at the baseline
// (left, x=0) — same mark spec StatusDistributionChart uses.
function roundedEndBarPath(x0, y0, width, height) {
  if (width <= 0) return "";
  const r = Math.min(BAR_RADIUS, width / 2, height / 2);
  return `M ${x0} ${y0}
    H ${x0 + width - r}
    A ${r} ${r} 0 0 1 ${x0 + width} ${y0 + r}
    V ${y0 + height - r}
    A ${r} ${r} 0 0 1 ${x0 + width - r} ${y0 + height}
    H ${x0}
    Z`;
}

function FailureReasonTable({ rows }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-accent/40">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-muted">Reason</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Attempts</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.reason} className="border-t border-border/70">
              <td className="px-3 py-2 text-foreground">
                {DELIVERY_ATTEMPT_REASON_LABELS[row.reason] ?? row.reason}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">{row.count}</td>
              <td className="px-3 py-2 text-right tabular-nums text-muted">{row.percent}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Delivery Attempt & Retry Management's "failure reason statistics"
 * requirement (e.g. "Customer unavailable: 42%") — every number here comes
 * straight from analytics.service.js's getFailureReasonStats (real
 * DeliveryAttempt counts for the selected period, never fabricated). One
 * consistent color throughout (unlike StatusDistributionChart's per-status
 * palette) since every bar here is the same series — failure count — just
 * broken out by category, ranked by count with direct value labels.
 */
export function FailureReasonChart({ failureReasonStats }) {
  const [hoverReason, setHoverReason] = useState(null);
  const total = failureReasonStats.reduce((sum, row) => sum + row.count, 0);
  const maxCount = Math.max(...failureReasonStats.map((row) => row.count), 1);
  const plotWidth = VIEW_WIDTH - PADDING.left - PADDING.right;
  const viewHeight =
    PADDING.top + failureReasonStats.length * ROW_BAND - ROW_GAP + PADDING.bottom;

  const hoverRow = failureReasonStats.find((row) => row.reason === hoverReason) ?? null;
  const hoverIndex = failureReasonStats.findIndex((row) => row.reason === hoverReason);

  return (
    <ChartCard
      title="Failure reasons"
      description="Every failed delivery attempt in this period, by reason"
      isEmpty={total === 0}
      emptyMessage="No failed delivery attempts in this period."
      table={<FailureReasonTable rows={failureReasonStats} />}
    >
      <div className="relative">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${viewHeight}`}
          className="h-auto w-full"
          role="img"
          aria-label="Failure reasons"
        >
          {failureReasonStats.map((row, index) => {
            const y = PADDING.top + index * ROW_BAND;
            const width = (row.count / maxCount) * plotWidth;
            const isHovered = hoverReason === row.reason;

            return (
              <g
                key={row.reason}
                className={CHART_VARIANT_CLASS.warning}
                onPointerEnter={() => setHoverReason(row.reason)}
                onPointerLeave={() =>
                  setHoverReason((current) => (current === row.reason ? null : current))
                }
              >
                <rect
                  x={0}
                  y={y}
                  width={VIEW_WIDTH}
                  height={ROW_HEIGHT}
                  fill="transparent"
                />
                <text
                  x={PADDING.left - 10}
                  y={y + ROW_HEIGHT / 2}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted text-[10px]"
                >
                  {DELIVERY_ATTEMPT_REASON_LABELS[row.reason] ?? row.reason}
                </text>
                <motion.path
                  d={roundedEndBarPath(PADDING.left, y, width, ROW_HEIGHT)}
                  fill="currentColor"
                  opacity={isHovered ? 1 : 0.85}
                  style={{ transformOrigin: "left" }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: BAR_ANIMATION_DURATION,
                    delay: barAnimationDelay(index, failureReasonStats.length),
                    ease: "easeOut",
                  }}
                />
                <text
                  x={PADDING.left + width + 8}
                  y={y + ROW_HEIGHT / 2}
                  dominantBaseline="middle"
                  className="fill-foreground text-[10px] font-medium tabular-nums"
                >
                  {row.count}
                </text>
              </g>
            );
          })}
        </svg>

        {hoverRow && (
          <div
            className="pointer-events-none absolute z-10 -translate-y-1/2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
            style={{
              left: `${((PADDING.left + 8) / VIEW_WIDTH) * 100}%`,
              top: `${((PADDING.top + hoverIndex * ROW_BAND + ROW_HEIGHT / 2) / viewHeight) * 100}%`,
            }}
          >
            <p className="font-semibold text-foreground">
              {hoverRow.percent}% of failed attempts
            </p>
            <p className="text-muted">
              {DELIVERY_ATTEMPT_REASON_LABELS[hoverRow.reason] ?? hoverRow.reason}
            </p>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
