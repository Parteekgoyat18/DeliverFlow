"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { formatCurrency, formatDateTime } from "@/lib/format";

const LIMIT = 10;

export function DeliveryHistoryTable({ staffId }) {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get(`/delivery-staff/${staffId}/history`, { params: { page, limit: LIMIT } })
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
  }, [staffId, page, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  if (state.status === "loading") {
    return (
      <Card className="space-y-3 p-4">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-5 w-full" />
        ))}
      </Card>
    );
  }

  if (state.status === "error") {
    return (
      <ErrorState
        title="Couldn't load delivery history"
        description={state.error?.message ?? "Please try again."}
        onRetry={retry}
      />
    );
  }

  if (state.data.history.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          title="No delivery history yet"
          description="Orders delivered by this executive will show up here once order management is live."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {state.data.history.map((entry, index) => (
                <motion.tr
                  key={entry.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                  className="text-foreground transition-colors hover:bg-accent/40"
                >
                  <td className="px-4 py-3 font-medium text-foreground">
                    <Link href={`/orders/${entry.id}`} className="hover:underline">
                      {entry.orderNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatCurrency(entry.totalAmount)}
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusBadge status={entry.status} />
                  </td>
                  <td className="px-4 py-3">{formatDateTime(entry.updatedAt)}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Pagination pagination={state.data.pagination} onPageChange={setPage} />
    </div>
  );
}
