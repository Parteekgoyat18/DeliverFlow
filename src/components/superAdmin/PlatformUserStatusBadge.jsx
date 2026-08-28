import { Badge } from "@/components/ui/Badge";
import {
  PLATFORM_USER_STATUS_LABELS,
  PLATFORM_USER_STATUS_BADGE_VARIANTS,
} from "@/lib/superAdmin";

export function PlatformUserStatusBadge({ status }) {
  return (
    <Badge variant={PLATFORM_USER_STATUS_BADGE_VARIANTS[status] ?? "neutral"}>
      {PLATFORM_USER_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
