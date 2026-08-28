import { Badge } from "@/components/ui/Badge";
import { AVAILABILITY_LABELS, AVAILABILITY_BADGE_VARIANTS } from "@/lib/availability";

export function AvailabilityBadge({ availability }) {
  return (
    <Badge variant={AVAILABILITY_BADGE_VARIANTS[availability] ?? "neutral"}>
      {AVAILABILITY_LABELS[availability] ?? availability}
    </Badge>
  );
}
