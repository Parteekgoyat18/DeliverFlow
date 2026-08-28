"use client";

import { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { niceMax, formatChartDay } from "@/lib/chartUtils";

const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 220;
const PADDING = { top: 16, right: 12, bottom: 28, left: 44 };
const PLOT_WIDTH = VIEW_WIDTH - PADDING.left - PADDING.right;
const PLOT_HEIGHT = VIEW_HEIGHT - PADDING.top - PADDING.bottom;
const MAX_X_LABELS = 7;

/**
 * A single-series line/area chart (orders-over-time, revenue-over-time).
 * Single series needs no legend (dataviz skill) — the chart's title already
 * names what's plotted; identity here is the title, not a color to decode.
 * `colorClass` is a Tailwind text-color utility consumed via `currentColor`
 * so the same class drives the stroke, area fill, and end-marker.
 */
export function LineSeriesChart({ data, colorClass, formatValue, ariaLabel }) {
  const wrapperRef = useRef(null);
  const [hoverIndex, setHoverIndex] = useState(null);

  const maxValue = useMemo(
    () => niceMax(Math.max(...data.map((d) => d.value), 0)),
    [data]
  );

  const xFor = (index) =>
    PADDING.left + (data.length <= 1 ? PLOT_WIDTH / 2 : (index / (data.length - 1)) * PLOT_WIDTH);
  const yFor = (value) => PADDING.top + PLOT_HEIGHT - (value / maxValue) * PLOT_HEIGHT;
  const baselineY = yFor(0);

  const linePath = data
    .map((point, index) => `${index === 0 ? "M" : "L"} ${xFor(index)} ${yFor(point.value)}`)
    .join(" ");
  const areaPath =
    data.length > 0
      ? `${linePath} L ${xFor(data.length - 1)} ${baselineY} L ${xFor(0)} ${baselineY} Z`
      : "";

  const yTicks = [0, maxValue / 2, maxValue];

  const labelStep = Math.max(1, Math.ceil(data.length / MAX_X_LABELS));
  const xLabelIndices = data
    .map((_, index) => index)
    .filter((index) => index % labelStep === 0 || index === data.length - 1);

  function handlePointerMove(event) {
    if (!wrapperRef.current || data.length === 0) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    const pointerX = fraction * VIEW_WIDTH;
    let nearest = 0;
    let nearestDistance = Infinity;
    data.forEach((_, index) => {
      const distance = Math.abs(xFor(index) - pointerX);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    });
    setHoverIndex(nearest);
  }

  const hoverPoint = hoverIndex !== null ? data[hoverIndex] : null;

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHoverIndex(null)}
    >
      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className={cn("h-auto w-full", colorClass)}
        role="img"
        aria-label={ariaLabel}
      >
        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={PADDING.left}
              x2={VIEW_WIDTH - PADDING.right}
              y1={yFor(tick)}
              y2={yFor(tick)}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={PADDING.left - 8}
              y={yFor(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted text-[9px]"
            >
              {formatValue(tick, { compact: true })}
            </text>
          </g>
        ))}

        {xLabelIndices.map((index) => (
          <text
            key={index}
            x={xFor(index)}
            y={VIEW_HEIGHT - 8}
            textAnchor="middle"
            className="fill-muted text-[9px]"
          >
            {formatChartDay(data[index].date)}
          </text>
        ))}

        {areaPath && (
          <motion.path
            d={areaPath}
            fill="currentColor"
            fillOpacity={0.1}
            stroke="none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, ease: "easeOut" }}
          />
        )}
        {linePath && (
          <motion.path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1, ease: "easeOut" }}
          />
        )}

        {data.length > 0 && (
          <motion.circle
            cx={xFor(data.length - 1)}
            cy={yFor(data[data.length - 1].value)}
            r={4}
            fill="currentColor"
            className="stroke-card"
            strokeWidth={2}
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: 0.9, ease: "easeOut" }}
          />
        )}

        {hoverPoint && (
          <line
            x1={xFor(hoverIndex)}
            x2={xFor(hoverIndex)}
            y1={PADDING.top}
            y2={VIEW_HEIGHT - PADDING.bottom}
            className="stroke-border"
            strokeWidth={1}
          />
        )}
        {hoverPoint && (
          <circle
            cx={xFor(hoverIndex)}
            cy={yFor(hoverPoint.value)}
            r={4}
            fill="currentColor"
            className="stroke-card"
            strokeWidth={2}
          />
        )}
      </svg>

      {hoverPoint && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: `${(xFor(hoverIndex) / VIEW_WIDTH) * 100}%`,
            top: `${(yFor(hoverPoint.value) / VIEW_HEIGHT) * 100}%`,
          }}
        >
          <p className="font-semibold text-foreground">{formatValue(hoverPoint.value)}</p>
          <p className="text-muted">{formatChartDay(hoverPoint.date)}</p>
        </div>
      )}
    </div>
  );
}
