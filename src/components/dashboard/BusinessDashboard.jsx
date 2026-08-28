"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { DecorativeLeaves } from "@/components/layout/DecorativeLeaves";
import { ErrorState } from "@/components/ui/ErrorState";
import { MessageAlertIcon } from "@/components/layout/icons";
import { KpiCardsRow } from "@/components/dashboard/KpiCardsRow";
import { LiveDeliveryTrackingCard } from "@/components/dashboard/LiveDeliveryTrackingCard";
import { RecentOrdersCard } from "@/components/dashboard/RecentOrdersCard";
import { RevenueOverviewCard } from "@/components/dashboard/RevenueOverviewCard";
import { DeliveryPerformanceCard } from "@/components/dashboard/DeliveryPerformanceCard";
import { TopDeliveryBoysCard } from "@/components/dashboard/TopDeliveryBoysCard";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";

// The page-level greeting ("Good Morning, {name}! 🌿" + date selector +
// notification bell) already lives in Topbar.jsx and renders above every
// page, dashboard included — this component owns only the content below it.
export function BusinessDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get("/dashboard/business")
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", data, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", data: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => {
    setState({ status: "loading", data: null, error: null });
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <PageContainer className="relative overflow-hidden">
      <DecorativeLeaves className="pointer-events-none absolute -bottom-8 right-0 hidden h-56 w-56 text-primary opacity-[0.07] lg:block" />

      {state.status === "loading" && <DashboardSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load the dashboard"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "ready" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="relative space-y-6"
        >
          {state.data.failedDeliveries.length > 0 && (
            <Link
              href="/orders"
              className="flex items-center gap-2 rounded-lg border border-warning-bg bg-warning-bg/60 px-4 py-2.5 text-sm text-warning transition-colors duration-150 hover:bg-warning-bg"
            >
              <MessageAlertIcon className="h-4 w-4 shrink-0" />
              {state.data.failedDeliveries.length} deliveries need a retry — view orders →
            </Link>
          )}

          <KpiCardsRow metrics={state.data.metrics} />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <LiveDeliveryTrackingCard deliveries={state.data.activeDeliveries} />
            </div>
            <RecentOrdersCard orders={state.data.recentOrders} />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <RevenueOverviewCard
              metrics={state.data.metrics}
              paymentSummary={state.data.paymentSummary}
            />
            <DeliveryPerformanceCard metrics={state.data.metrics} />
            <TopDeliveryBoysCard deliveries={state.data.activeDeliveries} />
          </div>
        </motion.div>
      )}
    </PageContainer>
  );
}
