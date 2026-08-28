"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PaymentStatusBadge } from "@/components/dashboard/StatusBadge";
import { PAYMENT_METHOD_LABELS } from "@/lib/paymentMethod";
import { formatCurrency, formatDateTime } from "@/lib/format";

export function PaymentTable({ payments, emptyDescription }) {
  if (payments.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No payments found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs font-medium uppercase tracking-wide text-muted">
              <th className="px-5 py-3.5 font-medium">Order</th>
              <th className="px-5 py-3.5 font-medium">Customer</th>
              <th className="px-5 py-3.5 font-medium">Method</th>
              <th className="px-5 py-3.5 text-right font-medium">Amount</th>
              <th className="px-5 py-3.5 font-medium">Status</th>
              <th className="px-5 py-3.5 font-medium">Reference</th>
              <th className="px-5 py-3.5 font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {payments.map((payment, index) => (
              <motion.tr
                key={payment.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                className="text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-5 py-4 font-medium">
                  {payment.orderNumber ? (
                    <Link
                      href={`/orders/${payment.orderId}`}
                      className="text-foreground hover:text-primary hover:underline underline-offset-2"
                    >
                      {payment.orderNumber}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-5 py-4 text-muted">{payment.customerName}</td>
                <td className="px-5 py-4">
                  {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                </td>
                <td className="px-5 py-4 text-right font-medium tabular-nums">
                  {formatCurrency(payment.amount)}
                  {payment.collectedAmount != null &&
                    payment.collectedAmount !== payment.amount && (
                      <span className="ml-1 text-xs font-normal text-warning">
                        (collected {formatCurrency(payment.collectedAmount)})
                      </span>
                    )}
                </td>
                <td className="px-5 py-4">
                  <PaymentStatusBadge status={payment.status} />
                </td>
                <td className="px-5 py-4 font-mono text-xs text-muted">
                  {payment.gatewayTransactionId ?? "—"}
                </td>
                <td className="px-5 py-4 text-muted">
                  {formatDateTime(payment.paidAt ?? payment.createdAt)}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
