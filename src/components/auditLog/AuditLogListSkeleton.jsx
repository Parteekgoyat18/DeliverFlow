import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

export function AuditLogListSkeleton() {
  return (
    <Card className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
    </Card>
  );
}
