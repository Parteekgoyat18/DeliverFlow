"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

function initialsOf(name) {
  return (name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

// Ranked by how many orders they're currently out delivering — the closest
// honest read of "top delivery boys" this dashboard's own data supports
// (activeDeliveries has no all-time/delivered-count per executive; that
// would need a new aggregation this redesign isn't adding).
function topExecutives(deliveries) {
  const counts = new Map();
  for (const delivery of deliveries) {
    if (!delivery.deliveryExecutiveName) continue;
    counts.set(
      delivery.deliveryExecutiveName,
      (counts.get(delivery.deliveryExecutiveName) ?? 0) + 1
    );
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
}

export function TopDeliveryBoysCard({ deliveries }) {
  const leaders = topExecutives(deliveries);

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-sm font-semibold text-foreground">Top Delivery Boys</h2>
      <p className="mt-0.5 text-xs text-muted">Most active right now</p>

      {leaders.length === 0 ? (
        <div className="mt-3">
          <EmptyState description="No executives currently out on delivery." />
        </div>
      ) : (
        <div className="mt-4 space-y-1">
          {leaders.map((leader, index) => (
            <motion.div
              key={leader.name}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, delay: index * 0.06 }}
              className="flex items-center gap-3 rounded-md px-1.5 py-2 transition-colors duration-150 hover:bg-accent/40"
            >
              <span className="w-5 text-xs font-semibold tabular-nums text-muted">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">
                {initialsOf(leader.name) || "?"}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {leader.name}
              </span>
              <span className="shrink-0 text-right">
                <span className="text-sm font-semibold text-foreground">{leader.count}</span>
                <span className="ml-1 text-xs text-muted">active</span>
              </span>
            </motion.div>
          ))}
        </div>
      )}
    </Card>
  );
}
