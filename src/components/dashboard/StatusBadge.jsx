import { Badge } from "@/components/ui/Badge";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_BADGE_VARIANTS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_BADGE_VARIANTS,
} from "@/lib/orderStatus";
import {
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_BADGE_VARIANTS,
} from "@/lib/invoiceStatus";

export function OrderStatusBadge({ status }) {
  return (
    <Badge variant={ORDER_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {ORDER_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }) {
  return (
    <Badge variant={PAYMENT_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {PAYMENT_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function InvoiceStatusBadge({ status }) {
  return (
    <Badge variant={INVOICE_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {INVOICE_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
