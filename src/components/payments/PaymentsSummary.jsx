"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/format";
import {
  BarChartIcon,
  CreditCardIcon,
  TruckIcon,
  ClockHistoryIcon,
} from "@/components/layout/icons";

const TILES = [
  {
    key: "totalRevenue",
    label: "Total Revenue",
    icon: BarChartIcon,
    chipClass: "bg-success-bg text-success",
  },
  {
    key: "onlineRevenue",
    label: "Online Payments",
    icon: CreditCardIcon,
    chipClass: "bg-accent text-primary",
  },
  {
    key: "codRevenue",
    label: "COD",
    icon: TruckIcon,
    chipClass: "bg-olive-bg text-olive",
  },
  {
    key: "pendingCod",
    label: "Pending COD",
    icon: ClockHistoryIcon,
    chipClass: "bg-warning-bg text-warning",
  },
];

function SummarySkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index} className="space-y-3 p-5">
          <div className="h-3 w-20 animate-pulse rounded bg-border/70" />
          <div className="h-7 w-24 animate-pulse rounded bg-border/70" />
        </Card>
      ))}
    </div>
  );
}

function LegendDot({ colorClass, label, value }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2 w-2 shrink-0 rounded-full ${colorClass}`} />
      {label} <span className="font-medium text-foreground">{value}</span>
    </span>
  );
}

export function PaymentsSummary({ summary }) {
  if (!summary) return <SummarySkeleton />;

  const collectedTotal = Math.max(
    summary.onlineRevenue + summary.codRevenue + summary.pendingCod,
    1
  );
  const onlinePct = (summary.onlineRevenue / collectedTotal) * 100;
  const codPct = (summary.codRevenue / collectedTotal) * 100;
  const pendingPct = (summary.pendingCod / collectedTotal) * 100;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
        {TILES.map((tile, index) => (
          <motion.div
            key={tile.key}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.05, ease: "easeOut" }}
          >
            <Card className="flex items-start justify-between gap-4 p-5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted">{tile.label}</p>
                <p className="mt-2 truncate text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {formatCurrency(summary[tile.key])}
                </p>
              </div>
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tile.chipClass}`}
              >
                <tile.icon className="h-5 w-5" />
              </span>
            </Card>
          </motion.div>
        ))}
      </div>

      <Card className="p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">Revenue composition</h2>
          <p className="text-xs text-muted">Collected + outstanding COD, matching filters</p>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-border/60">
          <div className="bg-primary" style={{ width: `${onlinePct}%` }} />
          <div className="bg-secondary" style={{ width: `${codPct}%` }} />
          <div className="bg-warning/70" style={{ width: `${pendingPct}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
          <LegendDot
            colorClass="bg-primary"
            label="Online"
            value={formatCurrency(summary.onlineRevenue)}
          />
          <LegendDot
            colorClass="bg-secondary"
            label="COD collected"
            value={formatCurrency(summary.codRevenue)}
          />
          <LegendDot
            colorClass="bg-warning/70"
            label="Pending COD"
            value={formatCurrency(summary.pendingCod)}
          />
        </div>
      </Card>
    </div>
  );
}
