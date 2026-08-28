"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/dashboard/StatusBadge";
import { formatCurrency, formatDateTime } from "@/lib/format";

export function OrderTable({ orders, emptyDescription }) {
  if (orders.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No orders found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <>
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium uppercase tracking-wide text-muted">
                <th className="px-5 py-3.5 font-medium">Order</th>
                <th className="px-5 py-3.5 font-medium">Customer</th>
                <th className="px-5 py-3.5 text-right font-medium">Amount</th>
                <th className="px-5 py-3.5 font-medium">Payment</th>
                <th className="px-5 py-3.5 font-medium">Delivery Executive</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 font-medium">Date</th>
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
                  <td className="px-5 py-4 font-medium">
                    <Link
                      href={`/orders/${order.id}`}
                      className="text-foreground hover:text-primary hover:underline underline-offset-2"
                    >
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-col">
                      <span>{order.customerName}</span>
                      {order.customerPhone && (
                        <span className="text-xs text-muted">{order.customerPhone}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-right font-medium tabular-nums">
                    {formatCurrency(order.totalAmount)}
                  </td>
                  <td className="px-5 py-4">
                    {order.paymentStatus && <PaymentStatusBadge status={order.paymentStatus} />}
                  </td>
                  <td className="px-5 py-4 text-muted">
                    {order.deliveryExecutiveName ?? "—"}
                  </td>
                  <td className="px-5 py-4">
                    <OrderStatusBadge status={order.status} />
                  </td>
                  <td className="px-5 py-4 text-muted">{formatDateTime(order.createdAt)}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
        {orders.map((order, index) => (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
          >
            <Link href={`/orders/${order.id}`}>
              <Card className="p-4 transition-colors hover:border-secondary/40">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-foreground">{order.orderNumber}</p>
                  <OrderStatusBadge status={order.status} />
                </div>
                <div className="mt-2 flex flex-col">
                  <span className="text-sm text-foreground">{order.customerName}</span>
                  {order.customerPhone && (
                    <span className="text-xs text-muted">{order.customerPhone}</span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    {formatCurrency(order.totalAmount)}
                  </span>
                  {order.paymentStatus && <PaymentStatusBadge status={order.paymentStatus} />}
                </div>
                <dl className="mt-3 space-y-1 text-xs text-muted">
                  <div>{order.deliveryExecutiveName ?? "—"}</div>
                  <div>{formatDateTime(order.createdAt)}</div>
                </dl>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>
    </>
  );
}
