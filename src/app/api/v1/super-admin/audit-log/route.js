import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { validateQuery } from "@/server/utils/validateQuery";
import { listPlatformAuditLogsQuerySchema } from "@/server/validation/auditLog.validation";
import { listPlatformAuditLogs } from "@/server/services/auditLog.service";

// Platform-wide audit log — every business by default, or one business when
// ?businessId=... is supplied. Supersedes the narrower SuperAdminAuditLog
// (which only ever covered 4 business/user status-change actions); every
// audit-worthy action in the app, tenant and platform alike, now lands here.
export const GET = withRole(ROLES.SUPER_ADMIN)(async (request) => {
  const query = validateQuery(request, listPlatformAuditLogsQuerySchema);
  const { entries, pagination } = await listPlatformAuditLogs(query);
  return successResponse({ entries }, { meta: { pagination } });
});
