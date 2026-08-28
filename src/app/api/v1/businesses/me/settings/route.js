import { withRole } from "@/server/middleware/withRole";
import { ROLES } from "@/server/constants/roles";
import { successResponse } from "@/server/utils/apiResponse";
import { getBusinessSettings } from "@/server/services/business.service";

// Combined read of every Business Settings section — Owner and Manager both
// need this (Managers need visibility into e.g. the minimum order amount or
// their own granted capabilities), even though only the Owner can PATCH any
// individual section (see /profile, /delivery-settings, /order-settings,
// /staff-permissions in this same directory tree).
export const GET = withRole(
  ROLES.BUSINESS_OWNER,
  ROLES.BUSINESS_MANAGER
)(async (request, { user }) => {
  const settings = await getBusinessSettings(user);
  return successResponse(settings);
});
