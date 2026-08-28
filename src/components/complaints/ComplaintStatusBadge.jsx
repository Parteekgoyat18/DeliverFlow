import { Badge } from "@/components/ui/Badge";
import {
  COMPLAINT_STATUS_LABELS,
  COMPLAINT_STATUS_BADGE_VARIANTS,
} from "@/lib/complaint";

export function ComplaintStatusBadge({ status }) {
  return (
    <Badge variant={COMPLAINT_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {COMPLAINT_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
