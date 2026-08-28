"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { BusinessStatusBadge } from "@/components/superAdmin/BusinessStatusBadge";
import { formatDateTime } from "@/lib/format";

export function BusinessTable({ businesses, emptyDescription }) {
  if (businesses.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No businesses found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Contact email</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {businesses.map((business, index) => (
              <motion.tr
                key={business.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                className="text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  <Link
                    href={`/super-admin/businesses/${business.id}`}
                    className="hover:underline"
                  >
                    {business.name}
                  </Link>
                </td>
                <td className="px-4 py-3">{business.businessType}</td>
                <td className="px-4 py-3">{business.contactEmail || "—"}</td>
                <td className="px-4 py-3">
                  <BusinessStatusBadge status={business.status} />
                </td>
                <td className="px-4 py-3">{formatDateTime(business.createdAt)}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
