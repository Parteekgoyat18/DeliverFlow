"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/axios";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatCard } from "@/components/dashboard/StatCard";

export function PerformanceMetrics({ staffId }) {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get(`/delivery-staff/${staffId}/metrics`)
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", data: data.metrics, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", data: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [staffId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  if (state.status === "loading") {
    return (
      <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-12" />
          </div>
        ))}
      </Card>
    );
  }

  if (state.status === "error") {
    return (
      <ErrorState
        title="Couldn't load performance metrics"
        description={state.error?.message ?? "Please try again."}
        onRetry={retry}
      />
    );
  }

  const { data } = state;
  const items = [
    { label: "Total assigned", value: data.totalAssigned, accent: "neutral" },
    { label: "Delivered", value: data.delivered, accent: "success" },
    { label: "Active deliveries", value: data.activeDeliveries, accent: "info" },
    { label: "Failed attempts", value: data.failedAttempts, accent: "warning" },
    { label: "Cancelled", value: data.cancelled, accent: "danger" },
    {
      label: "Completion rate",
      value: `${data.completionRatePercent}%`,
      accent: "success",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {items.map((item, index) => (
        <StatCard key={item.label} index={index} {...item} />
      ))}
    </div>
  );
}
