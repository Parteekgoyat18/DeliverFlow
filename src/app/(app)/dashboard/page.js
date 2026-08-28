"use client";

import { useAuth } from "@/context/AuthContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { BusinessDashboard } from "@/components/dashboard/BusinessDashboard";
import { DeliveryExecutiveDashboard } from "@/components/dashboard/DeliveryExecutiveDashboard";
import { SuperAdminDashboard } from "@/components/superAdmin/SuperAdminDashboard";

const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin",
  BUSINESS_OWNER: "Business Owner",
  BUSINESS_MANAGER: "Business Manager",
  DELIVERY_EXECUTIVE: "Delivery Executive",
  CUSTOMER: "Customer",
};

// Only these roles get the business dashboard — everyone else (delivery
// executives, customers) sees the plain landing view below until their own
// home views are built.
const DASHBOARD_ROLES = ["BUSINESS_OWNER", "BUSINESS_MANAGER"];

export default function Home() {
  const { user, business } = useAuth();

  if (user?.role === "SUPER_ADMIN") {
    return <SuperAdminDashboard />;
  }

  if (user?.role && DASHBOARD_ROLES.includes(user.role)) {
    return <BusinessDashboard />;
  }

  if (user?.role === "DELIVERY_EXECUTIVE") {
    return <DeliveryExecutiveDashboard />;
  }

  return (
    <PageContainer>
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold text-foreground">
          Welcome, {user?.name}
        </h1>
        {user?.role && (
          <Badge variant="info">{ROLE_LABELS[user.role] ?? user.role}</Badge>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">
        {business ? business.name : "Application shell and UI foundation."}
      </p>
      <div className="mt-8">
        <EmptyState
          title="No data yet"
          description="Business, order, and delivery data will appear here once Phase 1 features are built."
        />
      </div>
    </PageContainer>
  );
}
