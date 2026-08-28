"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loading } from "@/components/ui/Loading";
import { StatCard } from "@/components/dashboard/StatCard";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { formatCurrency, formatDateTime, formatAddressOneLine } from "@/lib/format";

// Not a live-push feed (no sockets/live-tracking yet — that's Phase 5) but
// polling keeps a newly-assigned order showing up without the executive
// having to manually reload, which is the "must immediately see it" ask.
const POLL_INTERVAL_MS = 20000;

export function DeliveryExecutiveDashboard() {
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get("/dashboard/delivery-executive")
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

  useEffect(() => {
    const timer = setInterval(() => setReloadKey((k) => k + 1), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  if (state.status === "loading") {
    return <Loading fullPage label="Loading your deliveries…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load your deliveries"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { deliveryExecutive, activeDeliveryCount, deliveries } = state.data;

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Welcome, {deliveryExecutive.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Your assigned deliveries for today.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/my-deliveries">
            <Button variant="outline" size="sm">
              My deliveries
            </Button>
          </Link>
          <Link href="/my-deliveries/history">
            <Button variant="ghost" size="sm">
              History
            </Button>
          </Link>
        </div>
      </div>

      <div className="mb-6 grid max-w-xs grid-cols-1 gap-4">
        <StatCard label="Active deliveries" value={activeDeliveryCount} accent="info" />
      </div>

      {deliveries.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            title="No deliveries assigned yet"
            description="Orders assigned to you will appear here as soon as a manager assigns them."
          />
        </Card>
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {deliveries.map((delivery, index) => (
            <motion.div
              key={delivery.orderId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
            >
              <Link href={`/my-deliveries/${delivery.orderId}`}>
                <Card className="p-4 transition-colors active:bg-accent">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-foreground">
                      {delivery.orderNumber}
                    </p>
                    <OrderStatusBadge status={delivery.status} />
                  </div>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-muted">
                        Customer
                      </dt>
                      <dd className="text-foreground">
                        {delivery.customerName}
                        {delivery.customerPhone && (
                          <span className="ml-1 text-xs text-muted">
                            ({delivery.customerPhone})
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">
                        Address
                      </dt>
                      <dd className="text-foreground">
                        {formatAddressOneLine(delivery.address)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Amount</dt>
                      <dd className="text-foreground">
                        {formatCurrency(delivery.amount)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-xs text-muted">
                    Placed {formatDateTime(delivery.createdAt)}
                  </p>
                </Card>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}
    </PageContainer>
  );
}
