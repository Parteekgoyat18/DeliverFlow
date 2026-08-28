"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatDateTime } from "@/lib/format";

export function UnassignedOrdersTable({ orders, onAssign }) {
  if (orders.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          title="No unassigned orders"
          description="New orders that need a delivery executive will show up here."
        />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Order</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Placed</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {orders.map((order, index) => (
              <motion.tr
                key={order.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                className="text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  <Link href={`/orders/${order.id}`} className="hover:underline">
                    {order.orderNumber}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col">
                    <span>{order.customerName}</span>
                    {order.customerPhone && (
                      <span className="text-xs text-muted">
                        {order.customerPhone}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  {formatCurrency(order.totalAmount)}
                </td>
                <td className="px-4 py-3">{formatDateTime(order.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  <Button size="sm" onClick={() => onAssign(order)}>
                    Assign
                  </Button>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
