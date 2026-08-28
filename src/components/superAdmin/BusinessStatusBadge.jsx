import { Badge } from "@/components/ui/Badge";
import {
  BUSINESS_ACCOUNT_STATUS_LABELS,
  BUSINESS_ACCOUNT_STATUS_BADGE_VARIANTS,
} from "@/lib/superAdmin";

export function BusinessStatusBadge({ status }) {
  return (
    <Badge variant={BUSINESS_ACCOUNT_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {BUSINESS_ACCOUNT_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
