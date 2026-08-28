import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

export function SuperAdminListSkeleton() {
  return (
    <Card className="space-y-3 p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
    </Card>
  );
}
