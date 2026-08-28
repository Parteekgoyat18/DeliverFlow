"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DeliveryStaffStatusBadge } from "@/components/deliveryStaff/DeliveryStaffStatusBadge";
import { AvailabilityBadge } from "@/components/deliveryStaff/AvailabilityBadge";
import { DeliveryStaffFormModal } from "@/components/deliveryStaff/DeliveryStaffFormModal";
import { PerformanceMetrics } from "@/components/deliveryStaff/PerformanceMetrics";
import { DeliveryHistoryTable } from "@/components/deliveryStaff/DeliveryHistoryTable";
import { formatDateTime } from "@/lib/format";
import { AVAILABILITY_LABELS } from "@/lib/availability";

// Every non-current status is offered as a one-click action; the confirm
// dialog states the destination status explicitly before committing.
const STATUS_ACTIONS = {
  ACTIVE: [
    { status: "INACTIVE", label: "Deactivate", variant: "outline" },
    { status: "SUSPENDED", label: "Suspend", variant: "danger" },
  ],
  INACTIVE: [
    { status: "ACTIVE", label: "Activate", variant: "primary" },
    { status: "SUSPENDED", label: "Suspend", variant: "danger" },
  ],
  SUSPENDED: [
    { status: "ACTIVE", label: "Activate", variant: "primary" },
    { status: "INACTIVE", label: "Deactivate", variant: "outline" },
  ],
};

const AVAILABILITY_OPTIONS = ["ONLINE", "OFFLINE", "BUSY"];

export function DeliveryStaffDetail({ staffId }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ status: "loading", staff: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [isChangingAvailability, setIsChangingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/delivery-staff/${staffId}`)
      .then(({ data }) => {
        if (!ignore)
          setState({ status: "ready", staff: data.deliveryExecutive, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", staff: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [staffId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function handleSaved(staff) {
    setIsFormOpen(false);
    setState({ status: "ready", staff, error: null });
    toast.success("Delivery executive updated.");
  }

  async function handleConfirmStatus() {
    setIsChangingStatus(true);
    setStatusError(null);
    try {
      const { data } = await api.patch(`/delivery-staff/${staffId}/status`, {
        status: pendingStatus.status,
      });
      setState({ status: "ready", staff: data.deliveryExecutive, error: null });
      toast.success(`Status updated to ${data.deliveryExecutive.status}.`);
      setPendingStatus(null);
    } catch (error) {
      setStatusError(
        error.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsChangingStatus(false);
    }
  }

  async function handleAvailabilityChange(event) {
    const availability = event.target.value;
    setIsChangingAvailability(true);
    setAvailabilityError(null);
    try {
      const { data } = await api.patch(`/delivery-staff/${staffId}/availability`, {
        availability,
      });
      setState({ status: "ready", staff: data.deliveryExecutive, error: null });
      toast.success("Availability updated.");
    } catch (error) {
      setState({ status: "ready", staff: state.staff, error: null });
      setAvailabilityError(error.message || "Couldn't update availability.");
    } finally {
      setIsChangingAvailability(false);
    }
  }

  if (state.status === "loading") {
    return <Loading fullPage label="Loading delivery executive…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this delivery executive"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { staff } = state;

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/delivery-staff")}
          >
            ← Back to delivery staff
          </Button>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {staff.name}
            </h1>
            <DeliveryStaffStatusBadge status={staff.status} />
            <AvailabilityBadge availability={staff.availability} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setIsFormOpen(true)}>
            Edit
          </Button>
          {STATUS_ACTIONS[staff.status].map((action) => (
            <Button
              key={action.status}
              variant={action.variant}
              onClick={() => {
                setStatusError(null);
                setPendingStatus(action);
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Details
          </h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-muted">Employee ID</dt>
              <dd className="text-foreground">{staff.employeeCode}</dd>
            </div>
            <div>
              <dt className="text-muted">Phone</dt>
              <dd className="text-foreground">{staff.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Email</dt>
              <dd className="text-foreground">{staff.email}</dd>
            </div>
            <div>
              <dt className="text-muted">Joined</dt>
              <dd className="text-foreground">
                {formatDateTime(staff.joinedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Availability</dt>
              <dd className="mt-1">
                <select
                  className="h-9 rounded-md border border-border bg-card px-2 text-sm text-foreground"
                  value={staff.availability}
                  onChange={handleAvailabilityChange}
                  disabled={isChangingAvailability}
                  aria-label="Set availability"
                >
                  {AVAILABILITY_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {AVAILABILITY_LABELS[value]}
                    </option>
                  ))}
                </select>
                {availabilityError && (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {availabilityError}
                  </p>
                )}
              </dd>
            </div>
          </dl>
        </Card>

        <div className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            Performance metrics
          </h2>
          <PerformanceMetrics staffId={staffId} />
        </div>
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-foreground">
          Delivery history
        </h2>
        <DeliveryHistoryTable staffId={staffId} />
      </div>

      <DeliveryStaffFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        staff={staff}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingStatus)}
        onClose={() => setPendingStatus(null)}
        onConfirm={handleConfirmStatus}
        title={pendingStatus ? `${pendingStatus.label} ${staff.name}?` : ""}
        description={
          statusError ? (
            <span role="alert" className="text-danger">
              {statusError}
            </span>
          ) : (
            `${staff.name}'s status will change to ${pendingStatus?.status}.`
          )
        }
        confirmLabel={pendingStatus?.label}
        confirmVariant={pendingStatus?.variant === "danger" ? "danger" : "primary"}
        isLoading={isChangingStatus}
      />
    </PageContainer>
  );
}
