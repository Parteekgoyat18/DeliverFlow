import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { listAvailableDeliveryExecutives } from "@/server/services/deliveryAssignment.service";

// ACTIVE delivery executives with availability + current active-delivery
// count, for the Delivery Assignment picker — deliberately separate from
// the paginated/filterable GET /delivery-staff list, which is for the
// Delivery Staff Management screen, not an assignment workflow.
export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const { deliveryExecutives } = await listAvailableDeliveryExecutives(user);
  return successResponse({ deliveryExecutives });
});
