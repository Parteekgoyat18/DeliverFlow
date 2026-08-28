import { Badge } from "@/components/ui/Badge";
import {
  DELIVERY_STAFF_STATUS_LABELS,
  DELIVERY_STAFF_STATUS_BADGE_VARIANTS,
} from "@/lib/deliveryStaffStatus";

export function DeliveryStaffStatusBadge({ status }) {
  return (
    <Badge variant={DELIVERY_STAFF_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {DELIVERY_STAFF_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
