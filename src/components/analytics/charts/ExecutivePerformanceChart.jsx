"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChartCard } from "@/components/analytics/charts/ChartCard";
import { CHART_VARIANT_CLASS } from "@/lib/chartColors";

const VIEW_WIDTH = 640;
const PADDING = { top: 8, right: 16, bottom: 8, left: 150 };
const SUB_BAR_HEIGHT = 9;
const SUB_BAR_GAP = 3;
const GROUP_HEIGHT = SUB_BAR_HEIGHT * 3 + SUB_BAR_GAP * 2;
const ROW_GAP = 16;
const ROW_BAND = GROUP_HEIGHT + ROW_GAP;
const BAR_RADIUS = 3;

// Entrance draw-in for each executive's bar group — same technique and
// time budget as StatusDistributionChart's bars (chart bucket:
// 800-1200ms total). Staggered by row (executive), not by sub-bar, so a
// group's delivered/failed/cancelled bars draw in together.
const BAR_ANIMATION_DURATION = 0.9;
const MAX_BAR_ANIMATION_TOTAL = 1.2;

function barAnimationDelay(index, count) {
  if (count <= 1) return 0;
  const maxDelay = (MAX_BAR_ANIMATION_TOTAL - BAR_ANIMATION_DURATION) / (count - 1);
  return index * Math.min(0.08, maxDelay);
}

const SERIES = [
  { key: "delivered", label: "Delivered", colorClass: CHART_VARIANT_CLASS.success },
  { key: "failed", label: "Failed", colorClass: CHART_VARIANT_CLASS.warning },
  { key: "cancelled", label: "Cancelled", colorClass: CHART_VARIANT_CLASS.danger },
];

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

function Legend() {
  return (
    <div className="mb-3 flex flex-wrap gap-4">
      {SERIES.map((series) => (
        <div key={series.key} className="flex items-center gap-1.5 text-xs">
          <span className={`h-2.5 w-2.5 rounded-sm bg-current ${series.colorClass}`} />
          <span className="text-muted">{series.label}</span>
        </div>
      ))}
    </div>
  );
}

function ExecutiveTable({ rows }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-accent/40">
          <tr>
            <th className="px-3 py-2 text-left font-medium text-muted">Executive</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Assigned</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Delivered</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Failed</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Cancelled</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Avg. delivery time</th>
            <th className="px-3 py-2 text-right font-medium text-muted">Success rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.deliveryStaffId} className="border-t border-border/70">
              <td className="px-3 py-2 text-foreground">
                {row.name}
                <span className="ml-1 text-xs text-muted">({row.employeeCode})</span>
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">
                {row.assigned}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">
                {row.delivered}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">{row.failed}</td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">
                {row.cancelled}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">
                {row.avgDeliveryTimeMinutes} min
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-foreground">
                {row.successRatePercent}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ExecutivePerformanceChart({ deliveryExecutivePerformance }) {
  const [hover, setHover] = useState(null); // { deliveryStaffId, seriesKey }

  const isEmpty = deliveryExecutivePerformance.length === 0;
  const maxValue = Math.max(
    ...deliveryExecutivePerformance.flatMap((row) =>
      SERIES.map((series) => row[series.key])
    ),
    1
  );
  const plotWidth = VIEW_WIDTH - PADDING.left - PADDING.right;
  const viewHeight =
    PADDING.top + deliveryExecutivePerformance.length * ROW_BAND - ROW_GAP + PADDING.bottom;

  const hoverRow = deliveryExecutivePerformance.find(
    (row) => row.deliveryStaffId === hover?.deliveryStaffId
  );
  const hoverSeries = SERIES.find((series) => series.key === hover?.seriesKey);
  const hoverRowIndex = deliveryExecutivePerformance.findIndex(
    (row) => row.deliveryStaffId === hover?.deliveryStaffId
  );

  return (
    <ChartCard
      title="Delivery executive performance"
      description="Delivered, failed and cancelled orders per executive in this period"
      isEmpty={isEmpty}
      emptyMessage="No orders were assigned to a delivery executive in this period."
      table={<ExecutiveTable rows={deliveryExecutivePerformance} />}
    >
      <Legend />
      <div className="relative">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${viewHeight}`}
          className="h-auto w-full"
          role="img"
          aria-label="Delivery executive performance"
        >
          {deliveryExecutivePerformance.map((row, rowIndex) => {
            const groupTop = PADDING.top + rowIndex * ROW_BAND;
            return (
              <g key={row.deliveryStaffId}>
                <text
                  x={PADDING.left - 10}
                  y={groupTop + 11}
                  textAnchor="end"
                  className="fill-foreground text-[10px] font-medium"
                >
                  {row.name}
                </text>
                <text
                  x={PADDING.left - 10}
                  y={groupTop + 24}
                  textAnchor="end"
                  className="fill-muted text-[9px]"
                >
                  {row.successRatePercent}% success
                </text>

                {SERIES.map((series, seriesIndex) => {
                  const value = row[series.key];
                  const width = (value / maxValue) * plotWidth;
                  const y = groupTop + seriesIndex * (SUB_BAR_HEIGHT + SUB_BAR_GAP);
                  const isHovered =
                    hover?.deliveryStaffId === row.deliveryStaffId &&
                    hover?.seriesKey === series.key;

                  return (
                    <g
                      key={series.key}
                      className={series.colorClass}
                      onPointerEnter={() =>
                        setHover({ deliveryStaffId: row.deliveryStaffId, seriesKey: series.key })
                      }
                      onPointerLeave={() =>
                        setHover((current) =>
                          current?.deliveryStaffId === row.deliveryStaffId &&
                          current?.seriesKey === series.key
                            ? null
                            : current
                        )
                      }
                    >
                      <rect
                        x={PADDING.left}
                        y={y}
                        width={plotWidth}
                        height={SUB_BAR_HEIGHT}
                        fill="transparent"
                      />
                      <motion.path
                        d={roundedEndBarPath(PADDING.left, y, width, SUB_BAR_HEIGHT)}
                        fill="currentColor"
                        opacity={isHovered ? 1 : 0.85}
                        style={{ transformOrigin: "left" }}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: BAR_ANIMATION_DURATION,
                          delay: barAnimationDelay(
                            rowIndex,
                            deliveryExecutivePerformance.length
                          ),
                          ease: "easeOut",
                        }}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        {hoverRow && hoverSeries && (
          <div
            className="pointer-events-none absolute z-10 -translate-y-1/2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
            style={{
              left: `${(PADDING.left / VIEW_WIDTH) * 100}%`,
              top: `${((PADDING.top + hoverRowIndex * ROW_BAND + GROUP_HEIGHT / 2) / viewHeight) * 100}%`,
            }}
          >
            <p className="font-semibold text-foreground">
              {hoverRow[hoverSeries.key]} {hoverSeries.label.toLowerCase()}
            </p>
            <p className="text-muted">{hoverRow.name}</p>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
