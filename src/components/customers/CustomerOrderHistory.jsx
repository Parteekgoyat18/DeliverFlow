"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/axios";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { formatCurrency, formatDateTime } from "@/lib/format";

const LIMIT = 10;

export function CustomerOrderHistory({ customerId }) {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get(`/customers/${customerId}/orders`, { params: { page, limit: LIMIT } })
      .then(({ data, meta }) => {
        if (!ignore) {
          setState({
            status: "ready",
            data: { ...data, pagination: meta.pagination },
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
  }, [customerId, page, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  if (state.status === "loading") {
    return (
      <Card className="space-y-3 p-4">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-5 w-full animate-pulse rounded bg-border/70" />
        ))}
      </Card>
    );
  }

  if (state.status === "error") {
    return (
      <ErrorState
        title="Couldn't load order history"
        description={state.error?.message ?? "Please try again."}
        onRetry={retry}
      />
    );
  }

  if (state.data.orders.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          title="No orders yet"
          description="Orders placed by this customer will show up here."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium uppercase tracking-wide text-muted">
                <th className="px-5 py-3.5 font-medium">Order</th>
                <th className="px-5 py-3.5 text-right font-medium">Amount</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {state.data.orders.map((order) => (
                <tr key={order.id} className="text-foreground transition-colors hover:bg-accent/40">
                  <td className="px-5 py-4 font-medium">
                    <Link
                      href={`/orders/${order.id}`}
                      className="text-foreground hover:text-primary hover:underline underline-offset-2"
                    >
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums">
                    {formatCurrency(order.totalAmount)}
                  </td>
                  <td className="px-5 py-4">
                    <OrderStatusBadge status={order.status} />
                  </td>
                  <td className="px-5 py-4 text-muted">{formatDateTime(order.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination pagination={state.data.pagination} onPageChange={setPage} />
    </div>
  );
}
