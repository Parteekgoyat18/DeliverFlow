import { StatCard } from "@/components/dashboard/StatCard";
import { formatCurrency } from "@/lib/format";

export function MetricsSummary({ metrics }) {
  const items = [
    { label: "Total orders", value: metrics.totalOrders, accent: "neutral" },
    { label: "Delivered orders", value: metrics.deliveredOrders, accent: "success" },
    { label: "Failed deliveries", value: metrics.failedDeliveries, accent: "warning" },
    { label: "Cancelled orders", value: metrics.cancelledOrders, accent: "danger" },
    { label: "Revenue", value: formatCurrency(metrics.revenue), accent: "success" },
    { label: "COD collected", value: formatCurrency(metrics.codCollected), accent: "info" },
    {
      label: "Avg. delivery time",
      value: `${metrics.avgDeliveryTimeMinutes} min`,
      accent: "info",
    },
    {
      label: "Delivery success rate",
      value: `${metrics.deliverySuccessRatePercent}%`,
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
