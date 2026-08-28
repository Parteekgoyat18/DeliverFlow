"use client";

import { motion } from "framer-motion";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { ORDER_STATUS_LABELS } from "@/lib/orderStatus";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

/**
 * Reusable order-status audit-trail timeline. Pure presentational — takes
 * only `events` (each with previousStatus/newStatus/changedBy/timestamp/
 * optional note, matching order.service.js's statusHistory shape) so it can
 * be dropped anywhere an order's history needs showing, not just
 * OrderDetail.
 */
export function OrderStatusTimeline({ events }) {
  if (!events || events.length === 0) {
    return (
      <p className="text-sm text-muted">
        No status changes recorded yet.
      </p>
    );
  }

  const ordered = [...events].reverse();

  return (
    <ol className="relative space-y-6 border-l border-border pl-6">
      {ordered.map((event, index) => (
        <motion.li
          key={`${event.newStatus}-${event.timestamp}-${index}`}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
          className="relative"
        >
          <span
            className={cn(
              "absolute top-1 -left-[29px] h-3 w-3 rounded-full border-2 border-card",
              index === 0 ? "bg-primary" : "bg-border"
            )}
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={event.newStatus} />
            {event.previousStatus && (
              <span className="text-xs text-muted">
                from {ORDER_STATUS_LABELS[event.previousStatus] ?? event.previousStatus}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            {formatDateTime(event.timestamp)} · {event.changedBy}
          </p>
          {event.note && (
            <p className="mt-1 text-sm text-muted">{event.note}</p>
          )}
        </motion.li>
      ))}
    </ol>
  );
}
