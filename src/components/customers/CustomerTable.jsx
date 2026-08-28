"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { CustomerStatusBadge } from "@/components/customers/CustomerStatusBadge";
import { formatCurrency } from "@/lib/format";

export function CustomerTable({ customers, emptyDescription }) {
  if (customers.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No customers found" description={emptyDescription} />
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
                <th className="px-5 py-3.5 font-medium">Name</th>
                <th className="px-5 py-3.5 font-medium">Phone</th>
                <th className="px-5 py-3.5 font-medium">Email</th>
                <th className="px-5 py-3.5 text-right font-medium">Orders</th>
                <th className="px-5 py-3.5 text-right font-medium">Total Spent</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {customers.map((customer, index) => (
                <motion.tr
                  key={customer.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                  className="text-foreground transition-colors hover:bg-accent/40"
                >
                  <td className="px-5 py-4 font-medium">
                    <Link
                      href={`/customers/${customer.id}`}
                      className="text-foreground hover:text-primary hover:underline underline-offset-2"
                    >
                      {customer.name}
                    </Link>
                  </td>
                  <td className="px-5 py-4 text-muted">{customer.phone}</td>
                  <td className="px-5 py-4 text-muted">{customer.email || "—"}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{customer.totalOrders}</td>
                  <td className="px-5 py-4 text-right font-medium tabular-nums">
                    {formatCurrency(customer.totalSpent)}
                  </td>
                  <td className="px-5 py-4">
                    <CustomerStatusBadge status={customer.status} />
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
        {customers.map((customer, index) => (
          <motion.div
            key={customer.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
          >
            <Link href={`/customers/${customer.id}`}>
              <Card className="p-4 transition-colors hover:border-secondary/40">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-foreground">{customer.name}</p>
                  <CustomerStatusBadge status={customer.status} />
                </div>
                <dl className="mt-3 space-y-1 text-xs text-muted">
                  <div>{customer.phone}</div>
                  {customer.email && <div className="truncate">{customer.email}</div>}
                </dl>
                <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-3 text-sm">
                  <span className="text-muted">
                    {customer.totalOrders} {customer.totalOrders === 1 ? "order" : "orders"}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatCurrency(customer.totalSpent)}
                  </span>
                </div>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>
    </>
  );
}
