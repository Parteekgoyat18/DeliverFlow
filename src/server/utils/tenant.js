import { ROLES } from "@/server/constants/roles";

/**
 * The ONLY place tenantId is derived — always from the authenticated
 * server-side user, never from a client-supplied body/query param.
 */
export function getTenantId(user) {
  return user.role === ROLES.SUPER_ADMIN ? null : String(user.businessId);
}
