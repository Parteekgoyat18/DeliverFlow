"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/dashboard/StatusBadge";
import { DeliveryStaffStatusBadge } from "@/components/deliveryStaff/DeliveryStaffStatusBadge";
import { AvailabilityBadge } from "@/components/deliveryStaff/AvailabilityBadge";
import { Avatar } from "@/components/deliveryStaff/DeliveryStaffList";
import { formatCurrency } from "@/lib/format";
import { CheckCircleIcon, AlertCircleIcon } from "@/components/layout/icons";

/**
 * One component per opsAiAssistant.service.js tool `displayType`, each
 * mirroring an existing list/detail pattern (OrderTable's mobile card,
 * DeliveryStaffList's Avatar + stat row) rather than inventing new visual
 * language — these just render inside the chat panel's narrower column, so
 * every list is a compact vertical stack instead of a table.
 */

function ResultShell({ children }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3 text-sm">
      {children}
    </div>
  );
}

function EmptyResult({ children }) {
  return (
    <ResultShell>
      <p className="text-muted">{children}</p>
    </ResultShell>
  );
}

function MetricTile({ label, value }) {
  return (
    <div className="rounded-md bg-accent/60 px-2.5 py-2">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

export function OrderListCard({ data }) {
  const orders = data?.orders ?? [];
  if (orders.length === 0) return <EmptyResult>No matching orders.</EmptyResult>;

  return (
    <ResultShell>
      {orders.map((order) => (
        <Link
          key={order.id}
          href={`/orders/${order.id}`}
          className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-accent/60"
        >
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{order.orderNumber}</p>
            <p className="truncate text-xs text-muted">{order.customerName}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-xs font-semibold tabular-nums text-foreground">
              {formatCurrency(order.totalAmount)}
            </span>
            <OrderStatusBadge status={order.status} />
          </div>
        </Link>
      ))}
    </ResultShell>
  );
}

export function OrderDetailCard({ data }) {
  if (!data) return <EmptyResult>Order not found.</EmptyResult>;

  return (
    <ResultShell>
      <div className="flex items-center justify-between">
        <Link
          href={`/orders/${data.id}`}
          className="font-medium text-foreground hover:text-primary hover:underline"
        >
          {data.orderNumber}
        </Link>
        <OrderStatusBadge status={data.status} />
      </div>
      {data.customer && (
        <p className="text-muted">
          {data.customer.name}
          {data.customer.phone ? ` · ${data.customer.phone}` : ""}
        </p>
      )}
      <div className="flex items-center justify-between border-t border-border pt-2">
        <span className="text-muted">Total</span>
        <span className="font-semibold tabular-nums text-foreground">
          {formatCurrency(data.totalAmount)}
        </span>
      </div>
      {data.deliveryStaff && (
        <p className="text-xs text-muted">Assigned to {data.deliveryStaff.name}</p>
      )}
      {data.payment?.status && (
        <div>
          <PaymentStatusBadge status={data.payment.status} />
        </div>
      )}
    </ResultShell>
  );
}

export function CustomerListCard({ data }) {
  const customers = data?.customers ?? [];
  if (customers.length === 0) return <EmptyResult>No matching customers.</EmptyResult>;

  return (
    <ResultShell>
      {customers.map((customer) => (
        <Link
          key={customer.id}
          href={`/customers/${customer.id}`}
          className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent/60"
        >
          <Avatar name={customer.name} />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{customer.name}</p>
            <p className="truncate text-xs text-muted">{customer.phone}</p>
          </div>
        </Link>
      ))}
    </ResultShell>
  );
}

export function CustomerDetailCard({ data }) {
  if (!data) return <EmptyResult>Customer not found.</EmptyResult>;

  return (
    <ResultShell>
      <div className="flex items-center gap-2.5">
        <Avatar name={data.name} />
        <div className="min-w-0">
          <Link
            href={`/customers/${data.id}`}
            className="block truncate font-medium text-foreground hover:text-primary hover:underline"
          >
            {data.name}
          </Link>
          <p className="truncate text-xs text-muted">{data.phone}</p>
        </div>
      </div>
      {data.email && <p className="text-xs text-muted">{data.email}</p>}
    </ResultShell>
  );
}

export function CustomerOrderHistoryCard({ data }) {
  const orders = data?.orders ?? [];
  if (orders.length === 0) return <EmptyResult>No previous orders.</EmptyResult>;

  return (
    <ResultShell>
      {orders.map((order) => (
        <div key={order.id} className="flex items-center justify-between gap-2 px-2 py-1">
          <Link
            href={`/orders/${order.id}`}
            className="font-medium text-foreground hover:text-primary hover:underline"
          >
            {order.orderNumber}
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-muted">
              {formatCurrency(order.totalAmount)}
            </span>
            <OrderStatusBadge status={order.status} />
          </div>
        </div>
      ))}
    </ResultShell>
  );
}

export function StaffListCard({ data }) {
  const staff = data?.deliveryExecutives ?? [];
  if (staff.length === 0) return <EmptyResult>No matching delivery staff.</EmptyResult>;

  return (
    <ResultShell>
      {staff.map((exec) => (
        <Link
          key={exec.id}
          href={`/delivery-staff/${exec.id}`}
          className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent/60"
        >
          <Avatar name={exec.name} photoUrl={exec.profilePhotoUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{exec.name}</p>
            <p className="truncate text-xs text-muted">{exec.employeeCode}</p>
          </div>
          <AvailabilityBadge availability={exec.availability} />
        </Link>
      ))}
    </ResultShell>
  );
}

export function StaffDetailCard({ data }) {
  if (!data) return <EmptyResult>Delivery staff member not found.</EmptyResult>;

  return (
    <ResultShell>
      <div className="flex items-center gap-2.5">
        <Avatar name={data.name} photoUrl={data.profilePhotoUrl} />
        <div className="min-w-0">
          <Link
            href={`/delivery-staff/${data.id}`}
            className="block truncate font-medium text-foreground hover:text-primary hover:underline"
          >
            {data.name}
          </Link>
          <p className="truncate text-xs text-muted">{data.employeeCode}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <DeliveryStaffStatusBadge status={data.status} />
        <AvailabilityBadge availability={data.availability} />
      </div>
    </ResultShell>
  );
}

export function StaffPerformanceCard({ data }) {
  if (!data) return <EmptyResult>No performance data.</EmptyResult>;

  const stats = [
    { label: "Delivered", value: data.delivered },
    { label: "Active", value: data.activeDeliveries },
    { label: "Failed", value: data.failedAttempts },
    { label: "Cancelled", value: data.cancelled },
  ];

  return (
    <ResultShell>
      <div className="flex items-center justify-between">
        <span className="text-muted">Completion rate</span>
        <span className="font-semibold tabular-nums text-foreground">
          {data.completionRatePercent}%
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2 border-t border-border pt-2 text-center">
        {stats.map((stat) => (
          <div key={stat.label}>
            <p className="font-semibold tabular-nums text-foreground">{stat.value}</p>
            <p className="text-[11px] text-muted">{stat.label}</p>
          </div>
        ))}
      </div>
    </ResultShell>
  );
}

export function DashboardCard({ data }) {
  if (!data?.metrics) return <EmptyResult>No dashboard data.</EmptyResult>;
  const { metrics } = data;

  return (
    <ResultShell>
      <div className="grid grid-cols-2 gap-2">
        <MetricTile label="Today's revenue" value={formatCurrency(metrics.todaysRevenue)} />
        <MetricTile label="Pending orders" value={metrics.pendingOrders} />
        <MetricTile label="Out for delivery" value={metrics.outForDeliveryOrders} />
        <MetricTile label="Retry required" value={metrics.retryRequired} />
      </div>
    </ResultShell>
  );
}

export function AnalyticsCard({ data }) {
  if (!data?.metrics) return <EmptyResult>No analytics data.</EmptyResult>;
  const { metrics, deliveryExecutivePerformance = [] } = data;
  const topPerformers = deliveryExecutivePerformance.slice(0, 3);

  return (
    <ResultShell>
      <div className="grid grid-cols-2 gap-2">
        <MetricTile label="Revenue" value={formatCurrency(metrics.revenue)} />
        <MetricTile label="Success rate" value={`${metrics.deliverySuccessRatePercent}%`} />
      </div>
      {topPerformers.length > 0 && (
        <div className="border-t border-border pt-2">
          <p className="mb-1 text-xs text-muted">Top delivery staff</p>
          {topPerformers.map((exec) => (
            <div key={exec.deliveryStaffId} className="flex items-center justify-between py-0.5">
              <span className="text-foreground">{exec.name}</span>
              <span className="text-xs tabular-nums text-muted">{exec.delivered} delivered</span>
            </div>
          ))}
        </div>
      )}
    </ResultShell>
  );
}

const RESULT_COMPONENTS = {
  orderList: OrderListCard,
  orderDetail: OrderDetailCard,
  customerList: CustomerListCard,
  customerDetail: CustomerDetailCard,
  customerOrderHistory: CustomerOrderHistoryCard,
  staffList: StaffListCard,
  staffDetail: StaffDetailCard,
  staffPerformance: StaffPerformanceCard,
  dashboard: DashboardCard,
  analytics: AnalyticsCard,
};

export function ToolResultCard({ toolCall }) {
  const Component = RESULT_COMPONENTS[toolCall?.displayType];
  if (!Component) return null;
  return <Component data={toolCall.data} />;
}

const CONFIRMATION_TITLES = {
  create_order: "Create this order?",
  assign_order: "Assign this order?",
  update_order_status: "Update this order's status?",
  cancel_order: "Cancel this order?",
};

function PreviewDetails({ preview }) {
  if (!preview) return null;
  const rows = [
    ["Order", preview.orderNumber],
    ["Customer", preview.customerName],
    ["Amount", preview.totalAmount != null ? formatCurrency(preview.totalAmount) : null],
    ["Current status", preview.currentStatus],
    ["Assign to", preview.staffName],
    ["New status", preview.toStatus],
    ["Subtotal", preview.subtotal != null ? formatCurrency(preview.subtotal) : null],
    ["Payment", preview.paymentMethod],
    ["Deliver to", preview.deliveryAddress],
    ["Reason", preview.reason],
  ].filter(([, value]) => value != null && value !== "");

  return (
    <ul className="flex flex-col gap-0.5 text-foreground">
      {rows.map(([label, value]) => (
        <li key={label} className="flex justify-between gap-3">
          <span className="shrink-0 text-muted">{label}</span>
          <span className="truncate text-right">{value}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Rendered for a `pendingAction` in the chat response — the mutating tool
 * has already paused (opsAiAssistant.service.js never executes it here), so
 * Confirm/Cancel simply re-post {history, confirmAction} to the same
 * endpoint (OpsAssistantWidget.jsx). `danger` (cancel_order only) swaps to
 * the red styling this feature's spec requires for destructive actions.
 */
export function ConfirmationPromptCard({ tool, danger, preview, onConfirm, onCancel, isLoading }) {
  const Icon = danger ? AlertCircleIcon : CheckCircleIcon;
  return (
    <div
      className={`flex flex-col gap-2 rounded-lg border p-3 text-sm ${
        danger ? "border-danger/30 bg-danger-bg" : "border-success/20 bg-success-bg"
      }`}
    >
      <div className={`flex items-center gap-2 font-medium ${danger ? "text-danger" : "text-success"}`}>
        <Icon className="h-4 w-4 shrink-0" />
        {CONFIRMATION_TITLES[tool] ?? "Confirm this action?"}
      </div>
      <PreviewDetails preview={preview} />
      <div className="mt-1 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isLoading}>
          Cancel
        </Button>
        <Button
          type="button"
          variant={danger ? "danger" : "primary"}
          size="sm"
          onClick={onConfirm}
          isLoading={isLoading}
        >
          Confirm
        </Button>
      </div>
    </div>
  );
}
