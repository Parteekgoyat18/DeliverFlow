"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChartCard } from "@/components/analytics/charts/ChartCard";
import { CHART_VARIANT_CLASS } from "@/lib/chartColors";
import { ORDER_STATUS_LABELS, ORDER_STATUS_BADGE_VARIANTS } from "@/lib/orderStatus";

const VIEW_WIDTH = 640;
const PADDING = { top: 8, right: 56, bottom: 8, left: 140 };
const ROW_HEIGHT = 22;
const ROW_GAP = 12;
const ROW_BAND = ROW_HEIGHT + ROW_GAP;
const BAR_RADIUS = 4;

// Entrance draw-in for the bars (chart bucket: 800-1200ms total, per the
// animation timing convention). Duration is fixed; the per-bar stagger
// delay shrinks as the row count grows so (barCount-1)*delay + duration
// never blows past MAX_BAR_ANIMATION_TOTAL even for long status lists.
const BAR_ANIMATION_DURATION = 0.9;
const MAX_BAR_ANIMATION_TOTAL = 1.2;

function barAnimationDelay(index, count) {
  if (count <= 1) return 0;
  const maxDelay = (MAX_BAR_ANIMATION_TOTAL - BAR_ANIMATION_DURATION) / (count - 1);
  return index * Math.min(0.08, maxDelay);
}

// Horizontal bar: rounded at the data-end (right), square at the baseline
// (left, x=0) — mark spec from the dataviz skill for bars/columns.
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

function StatusTable({ rows, total }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-accent/40">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-muted">Status</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Orders</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.status} className="border-t border-border/70">
              <td className="px-3 py-2 text-foreground">{ORDER_STATUS_LABELS[row.status]}</td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">{row.count}</td>
              <td className="px-3 py-2 text-right tabular-nums text-muted">
                {total > 0 ? `${Math.round((row.count / total) * 1000) / 10}%` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatusDistributionChart({ statusDistribution }) {
  const [hoverStatus, setHoverStatus] = useState(null);
  const total = statusDistribution.reduce((sum, row) => sum + row.count, 0);
  const maxCount = Math.max(...statusDistribution.map((row) => row.count), 1);
  const plotWidth = VIEW_WIDTH - PADDING.left - PADDING.right;
  const viewHeight = PADDING.top + statusDistribution.length * ROW_BAND - ROW_GAP + PADDING.bottom;

  const hoverRow = statusDistribution.find((row) => row.status === hoverStatus) ?? null;
  const hoverIndex = statusDistribution.findIndex((row) => row.status === hoverStatus);

  return (
    <ChartCard
      title="Delivery status distribution"
      description="Every order in this period, by current status"
      isEmpty={total === 0}
      emptyMessage="No orders in this period."
      table={<StatusTable rows={statusDistribution} total={total} />}
    >
      <div className="relative">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${viewHeight}`}
          className="h-auto w-full"
          role="img"
          aria-label="Delivery status distribution"
        >
          {statusDistribution.map((row, index) => {
            const y = PADDING.top + index * ROW_BAND;
            const width = (row.count / maxCount) * plotWidth;
            const colorClass = CHART_VARIANT_CLASS[ORDER_STATUS_BADGE_VARIANTS[row.status]];
            const isHovered = hoverStatus === row.status;

            return (
              <g
                key={row.status}
                className={colorClass}
                onPointerEnter={() => setHoverStatus(row.status)}
                onPointerLeave={() =>
                  setHoverStatus((current) => (current === row.status ? null : current))
                }
              >
                <rect x={0} y={y} width={VIEW_WIDTH} height={ROW_HEIGHT} fill="transparent" />
                <text
                  x={PADDING.left - 10}
                  y={y + ROW_HEIGHT / 2}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted text-[10px]"
                >
                  {ORDER_STATUS_LABELS[row.status]}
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
                    delay: barAnimationDelay(index, statusDistribution.length),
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
              {total > 0 ? `${Math.round((hoverRow.count / total) * 1000) / 10}%` : "0%"} of
              orders
            </p>
            <p className="text-muted">{ORDER_STATUS_LABELS[hoverRow.status]}</p>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
