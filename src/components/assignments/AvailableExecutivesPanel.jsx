"use client";

import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { AvailabilityBadge } from "@/components/deliveryStaff/AvailabilityBadge";

export function AvailableExecutivesPanel({ executives }) {
  if (executives.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          title="No available delivery executives"
          description="Activate a delivery executive to start assigning orders."
        />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-border/70">
        {executives.map((exec) => (
          <li key={exec.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {exec.name}
              </p>
              <p className="text-xs text-muted">
                {exec.employeeCode}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <AvailabilityBadge availability={exec.availability} />
              <span className="text-xs font-medium text-muted">
                {exec.activeDeliveryCount} active
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
