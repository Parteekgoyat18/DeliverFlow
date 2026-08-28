"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  InvoiceStatusBadge,
  PaymentStatusBadge,
} from "@/components/dashboard/StatusBadge";
import { PAYMENT_METHOD_LABELS } from "@/lib/paymentMethod";
import { formatCurrency, formatDateTime } from "@/lib/format";

export function InvoiceTable({
  invoices,
  emptyDescription,
  detailHrefBase,
  showCustomer = true,
}) {
  if (invoices.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No invoices found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Invoice</th>
              <th className="px-4 py-3 font-medium">Order</th>
              {showCustomer && <th className="px-4 py-3 font-medium">Customer</th>}
              <th className="px-4 py-3 text-right font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 font-medium">Issued</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {invoices.map((invoice, index) => (
              <motion.tr
                key={invoice.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                className="text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  <Link
                    href={`${detailHrefBase}/${invoice.id}`}
                    className="hover:underline"
                  >
                    {invoice.invoiceNumber}
                  </Link>
                </td>
                <td className="px-4 py-3">{invoice.orderNumber ?? "—"}</td>
                {showCustomer && (
                  <td className="px-4 py-3">{invoice.customerName ?? "—"}</td>
                )}
                <td className="px-4 py-3 text-right">
                  {formatCurrency(invoice.totalAmount)}
                </td>
                <td className="px-4 py-3">
                  <InvoiceStatusBadge status={invoice.status} />
                </td>
                <td className="px-4 py-3">
                  {invoice.paymentStatus ? (
                    <div className="flex flex-col gap-1">
                      <PaymentStatusBadge status={invoice.paymentStatus} />
                      <span className="text-xs text-muted">
                        {PAYMENT_METHOD_LABELS[invoice.paymentMethod] ??
                          invoice.paymentMethod}
                      </span>
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3">
                  {formatDateTime(invoice.issuedAt ?? invoice.createdAt)}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
