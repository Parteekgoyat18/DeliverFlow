"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/cn";
import { BusinessProfileForm } from "@/components/settings/BusinessProfileForm";
import { DeliverySettingsForm } from "@/components/settings/DeliverySettingsForm";
import { OrderSettingsForm } from "@/components/settings/OrderSettingsForm";
import { StaffPermissionsForm } from "@/components/settings/StaffPermissionsForm";

const TABS = [
  { key: "profile", label: "Business Profile" },
  { key: "delivery", label: "Delivery Settings" },
  { key: "orders", label: "Order Settings" },
  { key: "staff", label: "Staff Permissions" },
];

export function SettingsPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "BUSINESS_OWNER";
  const [activeTab, setActiveTab] = useState("profile");
  const [state, setState] = useState({ status: "loading", settings: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  // Tracks whether the currently rendered tab form has unsaved edits — only
  // one tab form is ever mounted at a time, so a single flag (rather than
  // one per tab) is enough; it's reset whenever a tab switch actually goes
  // through, since the next form mounts fresh.
  const [isActiveTabDirty, setIsActiveTabDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get("/businesses/me/settings")
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", settings: data, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", settings: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function updateSection(section) {
    return (value) =>
      setState((s) => ({ ...s, settings: { ...s.settings, [section]: value } }));
  }

  function handleTabChange(nextTab) {
    if (nextTab === activeTab) return;
    if (isActiveTabDirty) {
      setPendingTab(nextTab);
      return;
    }
    setActiveTab(nextTab);
  }

  function confirmTabChange() {
    setActiveTab(pendingTab);
    setPendingTab(null);
    setIsActiveTabDirty(false);
  }

  function cancelTabChange() {
    setPendingTab(null);
  }

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure your business profile, delivery and order policies, and staff
          permissions.
        </p>
      </div>

      {!canEdit && state.status === "ready" && (
        <div className="mb-4 rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
          You can view these settings, but only the Business Owner can change them.
        </div>
      )}

      {state.status === "loading" && <Loading fullPage label="Loading settings…" />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load settings"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "ready" && (
        <Card className="p-0">
          <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                className={cn(
                  "shrink-0 rounded-t-md px-3 py-2 text-sm font-medium transition-colors",
                  activeTab === tab.key
                    ? "border-b-2 border-foreground text-foreground"
                    : "text-muted hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-6">
            {activeTab === "profile" && (
              <BusinessProfileForm
                profile={state.settings.profile}
                canEdit={canEdit}
                onSaved={updateSection("profile")}
                onDirtyChange={setIsActiveTabDirty}
              />
            )}
            {activeTab === "delivery" && (
              <DeliverySettingsForm
                deliverySettings={state.settings.deliverySettings}
                canEdit={canEdit}
                onSaved={updateSection("deliverySettings")}
                onDirtyChange={setIsActiveTabDirty}
              />
            )}
            {activeTab === "orders" && (
              <OrderSettingsForm
                orderSettings={state.settings.orderSettings}
                canEdit={canEdit}
                onSaved={updateSection("orderSettings")}
                onDirtyChange={setIsActiveTabDirty}
              />
            )}
            {activeTab === "staff" && (
              <StaffPermissionsForm
                staffPermissions={state.settings.staffPermissions}
                canEdit={canEdit}
                onSaved={updateSection("staffPermissions")}
                onDirtyChange={setIsActiveTabDirty}
              />
            )}
          </div>
        </Card>
      )}

      <ConfirmDialog
        isOpen={pendingTab !== null}
        onClose={cancelTabChange}
        onConfirm={confirmTabChange}
        title="Discard unsaved changes?"
        description="You have unsaved changes on this tab. Switching tabs now will discard them."
        confirmLabel="Discard changes"
        confirmVariant="danger"
      />
    </PageContainer>
  );
}
