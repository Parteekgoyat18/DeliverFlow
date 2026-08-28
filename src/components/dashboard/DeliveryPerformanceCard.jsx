"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";

const SIZE = 128;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CENTER = SIZE / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function DeliveryPerformanceCard({ metrics }) {
  const totalResolved = metrics.deliveredOrders + metrics.failedDeliveries;
  const successRate =
    totalResolved > 0 ? Math.round((metrics.deliveredOrders / totalResolved) * 100) : 0;

  return (
    <Card className="flex flex-col items-center p-5 text-center sm:p-6">
      <div className="mb-1 w-full text-left">
        <h2 className="text-sm font-semibold text-foreground">Delivery Performance</h2>
        <p className="mt-0.5 text-xs text-muted">Today&apos;s success rate</p>
      </div>

      <div className="relative mt-2 h-32 w-32">
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            className={totalResolved > 0 ? "stroke-warning/30" : "stroke-border"}
            strokeWidth={STROKE}
          />
          <motion.circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            className="stroke-success"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
            initial={{ strokeDashoffset: CIRCUMFERENCE }}
            animate={{ strokeDashoffset: CIRCUMFERENCE * (1 - successRate / 100) }}
            transition={{ duration: 1, ease: "easeOut" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {totalResolved > 0 ? (
            <>
              <span className="text-2xl font-semibold tracking-tight text-foreground">
                {successRate}%
              </span>
              <span className="text-[11px] text-muted">Success Rate</span>
            </>
          ) : (
            <span className="px-4 text-[11px] text-muted">No deliveries yet</span>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-success" />
          {metrics.deliveredOrders} delivered
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-warning" />
          {metrics.failedDeliveries} failed
        </span>
      </div>
    </Card>
  );
}
