"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/format";
import {
  PackageIcon,
  ClockHistoryIcon,
  TruckIcon,
  ClipboardCheckIcon,
  RupeeIcon,
} from "@/components/layout/icons";

const ITEMS = [
  {
    key: "totalOrdersToday",
    label: "Total Orders",
    icon: PackageIcon,
    chipClass: "bg-accent text-primary",
  },
  {
    key: "pendingOrders",
    label: "Pending",
    icon: ClockHistoryIcon,
    chipClass: "bg-warning-bg text-warning",
  },
  {
    key: "outForDeliveryOrders",
    label: "Out for Delivery",
    icon: TruckIcon,
    chipClass: "bg-olive-bg text-olive",
  },
  {
    key: "deliveredOrders",
    label: "Delivered",
    icon: ClipboardCheckIcon,
    chipClass: "bg-success-bg text-success",
  },
  {
    key: "todaysRevenue",
    label: "Revenue Today",
    icon: RupeeIcon,
    chipClass: "bg-accent text-primary",
    format: formatCurrency,
  },
];

export function KpiCardsRow({ metrics }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
      {ITEMS.map((item, index) => (
        <motion.div
          key={item.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={{ y: -2 }}
          transition={{ duration: 0.3, delay: index * 0.05, ease: "easeOut" }}
        >
          <Card className="flex h-full min-h-[145px] items-start justify-between gap-4 p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted">{item.label}</p>
              <p className="mt-2 text-[30px] font-semibold tracking-tight text-foreground">
                {item.format ? item.format(metrics[item.key]) : metrics[item.key]}
              </p>
            </div>
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${item.chipClass}`}
            >
              <item.icon className="h-5 w-5" />
            </span>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
