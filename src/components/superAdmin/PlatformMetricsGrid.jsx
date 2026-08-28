import { StatCard } from "@/components/dashboard/StatCard";
import { formatCurrency } from "@/lib/format";

export function PlatformMetricsGrid({ dashboard }) {
  const items = [
    { label: "Total businesses", value: dashboard.totalBusinesses, accent: "neutral" },
    { label: "Active businesses", value: dashboard.activeBusinesses, accent: "success" },
    {
      label: "Suspended businesses",
      value: dashboard.suspendedBusinesses,
      accent: "danger",
    },
    { label: "Total users", value: dashboard.totalUsers, accent: "info" },
    { label: "Total orders", value: dashboard.totalOrders, accent: "neutral" },
    { label: "Total deliveries", value: dashboard.totalDeliveries, accent: "info" },
    {
      label: "Platform revenue",
      value: formatCurrency(dashboard.platformRevenue),
      accent: "success",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map((item, index) => (
        <StatCard key={item.label} index={index} {...item} />
      ))}
    </div>
  );
}
