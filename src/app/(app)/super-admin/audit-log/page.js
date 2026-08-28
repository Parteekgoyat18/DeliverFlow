import { Suspense } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { AuditLogPage } from "@/components/auditLog/AuditLogPage";
import { AuditLogListSkeleton } from "@/components/auditLog/AuditLogListSkeleton";

export default function Page() {
  return (
    <RequireAuth roles={["SUPER_ADMIN"]}>
      <Suspense fallback={<AuditLogListSkeleton />}>
        <AuditLogPage
          apiPath="/super-admin/audit-log"
          showBusiness
          title="Platform audit log"
          description="Every recorded action across every business on the platform, most recent first."
        />
      </Suspense>
    </RequireAuth>
  );
}
