"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { ErrorState } from "@/components/ui/ErrorState";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { DateRangeFilter } from "@/components/analytics/DateRangeFilter";
import { MetricsSummary } from "@/components/analytics/MetricsSummary";
import { OrdersOverTimeChart } from "@/components/analytics/charts/OrdersOverTimeChart";
import { RevenueOverTimeChart } from "@/components/analytics/charts/RevenueOverTimeChart";
import { StatusDistributionChart } from "@/components/analytics/charts/StatusDistributionChart";
import { ExecutivePerformanceChart } from "@/components/analytics/charts/ExecutivePerformanceChart";
import { FailureReasonChart } from "@/components/analytics/charts/FailureReasonChart";

function todayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function AnalyticsPage() {
  const [range, setRange] = useState("LAST_7_DAYS");
  const [customFrom, setCustomFrom] = useState(todayIsoDate());
  const [customTo, setCustomTo] = useState(todayIsoDate());
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  // Set from the filter's own change handlers (the event that starts a
  // refetch), not from inside the effect — keeps the previous charts on
  // screen, dimmed, instead of a skeleton flash (dataviz skill: "refetch
  // keeps the frame").
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isCustomIncomplete = range === "CUSTOM" && (!customFrom || !customTo);

  useEffect(() => {
    if (isCustomIncomplete) return undefined;
    let ignore = false;

    api
      .get("/analytics/business", {
        params: {
          range,
          dateFrom: range === "CUSTOM" ? customFrom : undefined,
          dateTo: range === "CUSTOM" ? customTo : undefined,
        },
      })
      .then(({ data }) => {
        if (!ignore) {
          setState({ status: "ready", data, error: null });
          setIsRefreshing(false);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setState((prev) => ({ status: "error", data: prev.data, error }));
          setIsRefreshing(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [range, customFrom, customTo, reloadKey, isCustomIncomplete]);

  const changeRange = useCallback((nextRange) => {
    setIsRefreshing(true);
    setRange(nextRange);
  }, []);

  const changeCustomFrom = useCallback((value) => {
    setIsRefreshing(true);
    setCustomFrom(value);
  }, []);

  const changeCustomTo = useCallback((value) => {
    setIsRefreshing(true);
    setCustomTo(value);
  }, []);

  const retry = useCallback(() => {
    setIsRefreshing(true);
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <PageContainer>
      <div className="mb-7">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
          Analytics
        </h1>
        <p className="mt-1 text-sm text-muted">
          Orders, revenue, and delivery performance for the selected period.
        </p>
      </div>

      <DateRangeFilter
        range={range}
        onRangeChange={changeRange}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={changeCustomFrom}
        onCustomToChange={changeCustomTo}
      />

      {isCustomIncomplete && !state.data && (
        <p className="py-12 text-center text-sm text-muted">
          Pick both a start and end date to view analytics.
        </p>
      )}

      {state.status === "loading" && !state.data && <DashboardSkeleton />}

      {state.status === "error" && !state.data && (
        <ErrorState
          title="Couldn't load analytics"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "error" && state.data && (
        <div className="mb-4 rounded-lg border border-danger/20 bg-danger-bg px-4 py-2.5 text-sm text-danger">
          Couldn&apos;t refresh analytics — showing the last loaded data.{" "}
          <button type="button" onClick={retry} className="font-medium underline">
            Retry
          </button>
        </div>
      )}

      {state.data && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: isRefreshing ? 0.6 : 1 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          <MetricsSummary metrics={state.data.metrics} />

          <div className="grid gap-6 lg:grid-cols-2">
            <OrdersOverTimeChart ordersByDay={state.data.ordersByDay} />
            <RevenueOverTimeChart revenueByDay={state.data.revenueByDay} />
            <StatusDistributionChart statusDistribution={state.data.statusDistribution} />
            <ExecutivePerformanceChart
              deliveryExecutivePerformance={state.data.deliveryExecutivePerformance}
            />
            <FailureReasonChart failureReasonStats={state.data.failureReasonStats} />
          </div>
        </motion.div>
      )}
    </PageContainer>
  );
}
