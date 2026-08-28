"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_TYPE_LABELS,
  getAuditActionBadgeVariant,
} from "@/lib/auditLog";
import { formatDateTime } from "@/lib/format";

// `showBusiness` is Super Admin's platform-wide view only — a tenant's own
// audit log is always its own business, so the column would be redundant
// there (same showCustomer-style parametrization InvoiceTable uses).
export function AuditLogTable({ entries, emptyDescription, showBusiness, onSelect }) {
  if (entries.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No audit log entries found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Entity</th>
              {showBusiness && <th className="px-4 py-3 font-medium">Business</th>}
              <th className="px-4 py-3 font-medium">IP address</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {entries.map((entry, index) => (
              <motion.tr
                key={entry.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                onClick={() => onSelect(entry)}
                tabIndex={0}
                role="button"
                aria-label={`View audit log entry: ${
                  AUDIT_ACTION_LABELS[entry.action] ?? entry.action
                } by ${entry.actorName} on ${formatDateTime(entry.createdAt)}`}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    onSelect(entry);
                  } else if (event.key === " ") {
                    event.preventDefault();
                    onSelect(entry);
                  }
                }}
                className="cursor-pointer text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-4 py-3 whitespace-nowrap text-foreground">
                  {formatDateTime(entry.createdAt)}
                </td>
                <td className="px-4 py-3">{entry.actorName}</td>
                <td className="px-4 py-3">
                  <Badge variant={getAuditActionBadgeVariant(entry.action)}>
                    {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <span className="text-muted">
                    {AUDIT_ENTITY_TYPE_LABELS[entry.entityType] ?? entry.entityType}
                  </span>
                  {entry.entityLabel && <span className="ml-1">{entry.entityLabel}</span>}
                </td>
                {showBusiness && (
                  <td className="px-4 py-3">{entry.business?.name ?? "—"}</td>
                )}
                <td className="px-4 py-3 text-muted">
                  {entry.ipAddress ?? "—"}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
