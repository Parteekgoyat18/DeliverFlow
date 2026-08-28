"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loading } from "@/components/ui/Loading";
import { Pagination } from "@/components/ui/Pagination";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { formatCurrency, formatDateTime, formatAddressOneLine } from "@/lib/format";

const LIMIT = 20;

/**
 * Shared list screen for the Delivery Executive's own deliveries — used for
 * both "My Deliveries" (scope=ACTIVE) and "Delivery History"
 * (scope=HISTORY). Large tappable cards, not a table, per this feature's
 * mobile-first requirement.
 */
export function DeliveryListPage({
  scope,
  title,
  description,
  emptyTitle,
  emptyDescription,
}) {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get("/delivery-executive/deliveries", { params: { scope, page, limit: LIMIT } })
      .then(({ data, meta }) => {
        if (!ignore) {
          setState({
            status: "ready",
            data: { deliveries: data.deliveries, pagination: meta.pagination },
            error: null,
          });
        }
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", data: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [scope, page, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  return (
    <PageContainer className="max-w-lg">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>

      {state.status === "loading" && <Loading label="Loading deliveries…" />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load deliveries"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "ready" && state.data.deliveries.length === 0 && (
        <Card className="p-6">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </Card>
      )}

      {state.status === "ready" && state.data.deliveries.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-3">
            {state.data.deliveries.map((delivery, index) => (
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
                    <p className="mt-2 text-sm text-foreground">
                      {delivery.customerName}
                    </p>
                    <p className="text-sm text-muted">
                      {formatAddressOneLine(delivery.address)}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">
                        {formatCurrency(delivery.amount)}
                      </span>
                      <span className="text-xs text-muted">
                        {formatDateTime(delivery.updatedAt)}
                      </span>
                    </div>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </div>
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </div>
      )}
    </PageContainer>
  );
}
