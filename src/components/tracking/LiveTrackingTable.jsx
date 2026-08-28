"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { TruckIcon, MapPinIcon } from "@/components/layout/icons";
import { formatDateTime } from "@/lib/format";
import { LOCATION_STALE_AFTER_MINUTES } from "@/lib/tracking";

// Same illustrative-route language as the dashboard's Live Delivery
// Tracking card (LiveDeliveryTrackingCard.jsx): a calm, stylized scene, not
// a literal live map — this page has real lat/lng per delivery (shown as
// text below), but no map-tiles/geocoding dependency exists in this project
// to plot them on an actual map.
const ROUTE_START = { x: 16, y: 74 };
const ROUTE_END = { x: 80, y: 26 };
const ROUTE_PATH = `M ${ROUTE_START.x} ${ROUTE_START.y} C 38 50, 55 66, ${ROUTE_END.x} ${ROUTE_END.y}`;
const STREET_PATHS = [
  "M -5 30 C 25 15, 60 40, 105 22",
  "M -5 60 C 30 78, 65 55, 105 70",
  "M -5 92 C 35 80, 70 96, 105 84",
];

function minutesAgo(dateValue) {
  if (!dateValue) return null;
  return Math.max(0, Math.round((Date.now() - new Date(dateValue).getTime()) / 60000));
}

function RouteScene() {
  return (
    <div className="relative h-36 overflow-hidden border-b border-border bg-accent/40">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {STREET_PATHS.map((d) => (
          <path
            key={d}
            d={d}
            fill="none"
            className="stroke-border"
            strokeWidth={0.6}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <motion.path
          d={ROUTE_PATH}
          fill="none"
          className="stroke-primary"
          strokeWidth={0.9}
          strokeLinecap="round"
          strokeDasharray="0.2 3.2"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </svg>

      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${ROUTE_START.x}%`, top: `${ROUTE_START.y}%` }}
      >
        <span className="absolute inset-0 flex items-center justify-center">
          <motion.span
            className="h-7 w-7 rounded-full bg-primary/25"
            animate={{ scale: [1, 2, 2], opacity: [0.6, 0, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
          />
        </span>
        <span className="relative flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-primary shadow-sm">
          <TruckIcon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ left: `${ROUTE_END.x}%`, top: `${ROUTE_END.y}%` }}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-secondary shadow-sm">
          <MapPinIcon className="h-3.5 w-3.5" />
        </span>
      </div>
    </div>
  );
}

function NoLocationScene() {
  return (
    <div className="flex h-36 flex-col items-center justify-center gap-1.5 border-b border-dashed border-border bg-accent/20 text-muted">
      <MapPinIcon className="h-5 w-5" />
      <p className="text-xs">No location captured yet</p>
    </div>
  );
}

function DeliveryCard({ delivery, index }) {
  const { location } = delivery;
  const age = minutesAgo(location?.lastUpdatedAt);
  const isStale = age !== null && age > LOCATION_STALE_AFTER_MINUTES;
  const executiveName = delivery.deliveryExecutive?.name ?? "Unassigned";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.04 }}
    >
      <Card className="overflow-hidden p-0">
        {location ? <RouteScene /> : <NoLocationScene />}

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/orders/${delivery.orderId}`}
              className="font-medium text-foreground hover:text-primary hover:underline underline-offset-2"
            >
              {delivery.orderNumber}
            </Link>
            <OrderStatusBadge status={delivery.status} />
          </div>
          <p className="mt-0.5 truncate text-sm text-muted">{delivery.customerName}</p>

          <div className="mt-3 space-y-2.5 border-t border-border/70 pt-3 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <TruckIcon className="h-3.5 w-3.5 shrink-0 text-secondary" />
              <span className="min-w-0 truncate">
                {executiveName}
                {delivery.deliveryExecutive?.phone && (
                  <span className="text-muted"> · {delivery.deliveryExecutive.phone}</span>
                )}
              </span>
            </div>

            <div className="flex items-start gap-2 text-foreground">
              <MapPinIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary" />
              {location ? (
                <div className="min-w-0">
                  <span>
                    {location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}
                    {location.accuracyMeters != null && (
                      <span className="text-muted"> (±{Math.round(location.accuracyMeters)}m)</span>
                    )}
                  </span>
                  <a
                    href={`https://www.google.com/maps?q=${location.latitude},${location.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-muted underline underline-offset-2 hover:text-primary"
                  >
                    View on map
                  </a>
                </div>
              ) : (
                <span className="text-muted">No location captured yet</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-muted">
              <span>
                {location?.lastUpdatedAt
                  ? `${formatDateTime(location.lastUpdatedAt)} · ${age === 0 ? "just now" : `${age}m ago`}`
                  : "—"}
              </span>
              {isStale && <Badge variant="warning">Stale</Badge>}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

export function LiveTrackingTable({ deliveries }) {
  if (deliveries.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          title="No active deliveries"
          description="Orders that are assigned or out for delivery, along with the assigned executive's last known location, will show up here."
        />
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {deliveries.map((delivery, index) => (
        <DeliveryCard key={delivery.orderId} delivery={delivery} index={index} />
      ))}
    </div>
  );
}
