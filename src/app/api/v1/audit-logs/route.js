import { withPermission } from "@/server/middleware/withPermission";
import { STAFF_PERMISSION } from "@/server/constants/businessSettings";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listAuditLogsQuerySchema } from "@/server/validation/auditLog.validation";
import { listAuditLogs } from "@/server/services/auditLog.service";

// Business Owner/Manager audit log — always scoped to the caller's own
// tenant (auditLog.service.js's listAuditLogs derives businessId from the
// authenticated user, never from the request).
export const GET = withPermission(STAFF_PERMISSION.VIEW_AUDIT_LOG)(async (
  request,
  { user }
) => {
  const query = validateQuery(request, listAuditLogsQuerySchema);
  const { entries, pagination } = await listAuditLogs(user, query);
  return successResponse({ entries }, { meta: { pagination } });
});
