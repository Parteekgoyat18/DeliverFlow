"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ComplaintStatusBadge } from "@/components/complaints/ComplaintStatusBadge";
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_PRIORITY_BADGE_VARIANTS,
} from "@/lib/complaint";
import { formatDateTime } from "@/lib/format";

function truncate(text, max = 80) {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

export function ComplaintTable({ complaints, emptyDescription }) {
  if (complaints.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No complaints found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Complaint</th>
              <th className="px-4 py-3 font-medium">AI Category</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Logged</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {complaints.map((complaint, index) => (
              <motion.tr
                key={complaint.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                className="text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  <Link href={`/complaints/${complaint.id}`} className="hover:underline">
                    {complaint.customer.name ?? "Unknown customer"}
                  </Link>
                </td>
                <td className="max-w-xs px-4 py-3">{truncate(complaint.description)}</td>
                <td className="px-4 py-3">
                  {complaint.aiAnalysis.category
                    ? (COMPLAINT_CATEGORY_LABELS[complaint.aiAnalysis.category] ??
                      complaint.aiAnalysis.category)
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  {complaint.aiAnalysis.priority ? (
                    <Badge
                      variant={
                        COMPLAINT_PRIORITY_BADGE_VARIANTS[complaint.aiAnalysis.priority]
                      }
                    >
                      {COMPLAINT_PRIORITY_LABELS[complaint.aiAnalysis.priority]}
                    </Badge>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3">
                  <ComplaintStatusBadge status={complaint.status} />
                </td>
                <td className="px-4 py-3">{formatDateTime(complaint.createdAt)}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
