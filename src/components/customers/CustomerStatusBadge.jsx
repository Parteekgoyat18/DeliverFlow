import { Badge } from "@/components/ui/Badge";
import {
  CUSTOMER_STATUS_LABELS,
  CUSTOMER_STATUS_BADGE_VARIANTS,
} from "@/lib/customerStatus";

export function CustomerStatusBadge({ status }) {
  return (
    <Badge variant={CUSTOMER_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {CUSTOMER_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
