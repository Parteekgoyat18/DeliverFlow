import { Suspense } from "react";
import { AuditLogPage } from "@/components/auditLog/AuditLogPage";
import { AuditLogListSkeleton } from "@/components/auditLog/AuditLogListSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<AuditLogListSkeleton />}>
      <AuditLogPage
        apiPath="/audit-logs"
        title="Audit log"
        description="Security and business actions recorded for your business, most recent first."
      />
    </Suspense>
  );
}
