"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatCurrency } from "@/lib/format";
import {
  dashboardStatusVariant,
  dashboardStatusLabel,
} from "@/components/dashboard/dashboardStatusStyle";

export function RecentOrdersCard({ orders }) {
  return (
    <Card className="flex h-full flex-col p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Recent Orders</h2>
          <p className="mt-0.5 text-xs text-muted">Latest orders placed</p>
        </div>
        <Link
          href="/orders"
          className="shrink-0 text-xs font-medium text-muted hover:text-primary hover:underline"
        >
          View all →
        </Link>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Orders placed for this business will show up here."
        />
      ) : (
        <div className="-mx-1 flex-1 divide-y divide-border/70 overflow-y-auto sm:max-h-[420px]">
          {orders.map((order, index) => (
            <motion.div
              key={order.orderId}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
              className="flex items-center justify-between gap-3 px-1 py-3 first:pt-1"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {order.orderNumber}
                </p>
                <p className="truncate text-xs text-muted">{order.customerName}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatCurrency(order.amount)}
                </p>
                <Badge
                  variant={dashboardStatusVariant(order.deliveryStatus)}
                  className="mt-1"
                >
                  {dashboardStatusLabel(order.deliveryStatus)}
                </Badge>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </Card>
  );
}
