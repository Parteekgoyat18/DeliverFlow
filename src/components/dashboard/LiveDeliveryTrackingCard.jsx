"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { TruckIcon, MapPinIcon } from "@/components/layout/icons";
import { formatCurrency, formatRelativeTime } from "@/lib/format";
import {
  dashboardStatusVariant,
  dashboardStatusLabel,
} from "@/components/dashboard/dashboardStatusStyle";

// Coordinates are illustrative (0-100 = percentage of the card), not real
// GPS — this dashboard's own /dashboard/business fetch has no location data
// (that lives behind /tracking/active-deliveries, a separate poll-based
// feed used by the Live Tracking page). The route below is a calm, stylized
// scene built from real order data, not a literal live map.
const ROUTE_START = { x: 16, y: 74 };
const ROUTE_END = { x: 80, y: 26 };
const ROUTE_PATH = `M ${ROUTE_START.x} ${ROUTE_START.y} C 38 50, 55 66, ${ROUTE_END.x} ${ROUTE_END.y}`;
const STREET_PATHS = [
  "M -5 30 C 25 15, 60 40, 105 22",
  "M -5 60 C 30 78, 65 55, 105 70",
  "M -5 92 C 35 80, 70 96, 105 84",
];

function ExecutiveMarker() {
  return (
    <div
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${ROUTE_START.x}%`, top: `${ROUTE_START.y}%` }}
    >
      <span className="absolute inset-0 flex items-center justify-center">
        <motion.span
          className="h-9 w-9 rounded-full bg-primary/20"
          animate={{ scale: [1, 2.1, 2.1], opacity: [0.6, 0, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
        />
      </span>
      <span className="relative flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-primary shadow-md">
        <TruckIcon className="h-4.5 w-4.5" />
      </span>
    </div>
  );
}

function DestinationMarker() {
  return (
    <div
      className="absolute -translate-x-1/2 -translate-y-full"
      style={{ left: `${ROUTE_END.x}%`, top: `${ROUTE_END.y}%` }}
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-primary shadow-sm">
        <MapPinIcon className="h-4 w-4" />
      </span>
    </div>
  );
}

function DeliveryPopup({ delivery }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.3, ease: "easeOut" }}
      className="absolute left-4 top-4 w-56 max-w-[calc(100%-2rem)] rounded-xl border border-border bg-card/95 p-3.5 shadow-md backdrop-blur"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">{delivery.orderNumber}</p>
        <Badge variant={dashboardStatusVariant(delivery.status)}>
          {dashboardStatusLabel(delivery.status)}
        </Badge>
      </div>
      <p className="mt-1 truncate text-xs text-muted">{delivery.customerName}</p>
      <div className="mt-2.5 flex items-center justify-between border-t border-border/70 pt-2.5 text-xs">
        <span className="truncate text-muted">
          {delivery.deliveryExecutiveName ?? "Unassigned"}
        </span>
        <span className="font-medium text-foreground">
          {formatCurrency(delivery.amount)}
        </span>
      </div>
      {delivery.assignedAt && (
        <p className="mt-1.5 text-[11px] text-muted/80">
          Assigned {formatRelativeTime(delivery.assignedAt)}
        </p>
      )}
    </motion.div>
  );
}

function MapScene({ delivery }) {
  return (
    <div
      className="relative h-64 overflow-hidden rounded-lg border border-border/70 sm:h-80"
      style={{
        background:
          "radial-gradient(circle at 14% 18%, rgba(232,245,233,0.9), transparent 55%)," +
          "radial-gradient(circle at 88% 88%, rgba(225,233,214,0.8), transparent 50%)," +
          "#FBFCF9",
      }}
    >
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
            stroke="#D9E0D1"
            strokeWidth={0.9}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <motion.path
          d={ROUTE_PATH}
          fill="none"
          stroke="#4A9B4E"
          strokeWidth={0.9}
          strokeLinecap="round"
          strokeDasharray="0.2 3.2"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
        />
      </svg>

      <ExecutiveMarker />
      <DestinationMarker />
      <DeliveryPopup delivery={delivery} />
    </div>
  );
}

function OtherDeliveriesList({ deliveries }) {
  if (deliveries.length === 0) return null;

  return (
    <div className="mt-4 max-h-32 divide-y divide-border/70 overflow-y-auto border-t border-border/70">
      {deliveries.map((delivery) => (
        <div
          key={delivery.orderId}
          className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-3"
        >
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{delivery.orderNumber}</p>
            <p className="truncate text-xs text-muted">
              {delivery.deliveryExecutiveName ?? "Unassigned"} · {delivery.customerName}
            </p>
          </div>
          <Badge variant={dashboardStatusVariant(delivery.status)} className="shrink-0">
            {dashboardStatusLabel(delivery.status)}
          </Badge>
        </div>
      ))}
    </div>
  );
}

export function LiveDeliveryTrackingCard({ deliveries }) {
  const featured =
    deliveries.find((delivery) => delivery.status === "OUT_FOR_DELIVERY") ??
    deliveries[0] ??
    null;
  const rest = featured
    ? deliveries.filter((delivery) => delivery.orderId !== featured.orderId)
    : [];

  return (
    <Card className="h-full p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Live Delivery Tracking</h2>
          <p className="mt-0.5 text-xs text-muted">Deliveries currently in progress</p>
        </div>
        <Link
          href="/live-tracking"
          className="shrink-0 text-xs font-medium text-muted hover:text-primary hover:underline"
        >
          View live tracking →
        </Link>
      </div>

      {featured ? (
        <>
          <MapScene delivery={featured} />
          <OtherDeliveriesList deliveries={rest} />
        </>
      ) : (
        <EmptyState
          title="No active deliveries"
          description="Orders that are assigned or out for delivery will show up here."
        />
      )}
    </Card>
  );
}
