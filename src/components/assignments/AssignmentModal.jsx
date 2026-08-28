"use client";

import { useEffect, useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { AvailabilityBadge } from "@/components/deliveryStaff/AvailabilityBadge";

// Only mounted while the modal is open (same fresh-mount-per-open pattern as
// CustomerFormModal/CustomerForm) — fetches its own list on every open so
// availability/active-count are always current, and needs no reset effect.
function AssignmentPicker({ order, onAssigned }) {
  const [state, setState] = useState({
    status: "loading",
    executives: null,
    error: null,
  });
  const [assigningId, setAssigningId] = useState(null);
  const [assignError, setAssignError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get("/delivery-staff/available")
      .then(({ data }) => {
        if (!ignore) {
          setState({ status: "ready", executives: data.deliveryExecutives, error: null });
        }
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", executives: null, error });
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function handleAssign(executiveId) {
    setAssigningId(executiveId);
    setAssignError(null);
    try {
      const { data } = await api.post(`/orders/${order.id}/assign`, {
        deliveryStaffId: executiveId,
      });
      onAssigned(data.order);
    } catch (error) {
      setAssignError(error.message || "Couldn't assign this order. Please try again.");
      setAssigningId(null);
    }
  }

  if (state.status === "loading") {
    return <Loading label="Loading delivery executives…" />;
  }

  if (state.status === "error") {
    return (
      <ErrorState
        title="Couldn't load delivery executives"
        description={state.error?.message ?? "Please try again."}
      />
    );
  }

  if (state.executives.length === 0) {
    return (
      <EmptyState
        title="No available delivery executives"
        description="Activate a delivery executive before assigning orders."
      />
    );
  }

  return (
    <div className="space-y-3">
      {assignError && (
        <p className="text-sm text-danger">{assignError}</p>
      )}
      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {state.executives.map((exec) => {
          const isCurrent = exec.id === order.currentDeliveryStaffId;
          return (
            <li
              key={exec.id}
              className="flex items-center justify-between gap-3 rounded-md border border-border p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {exec.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <AvailabilityBadge availability={exec.availability} />
                  <span className="text-xs text-muted">
                    {exec.activeDeliveryCount} active{" "}
                    {exec.activeDeliveryCount === 1 ? "delivery" : "deliveries"}
                  </span>
                </div>
              </div>
              {isCurrent ? (
                <Badge variant="info">Currently assigned</Badge>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={assigningId === exec.id}
                  disabled={assigningId !== null}
                  onClick={() => handleAssign(exec.id)}
                >
                  Assign
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Shared assignment picker used both from the manager's Assignments page
 * (first assignment of a PENDING order) and from OrderDetail (assign or
 * reassign) — the backend (assignDeliveryStaff) decides which of those it
 * is based on the order's current status, so this component doesn't need
 * to know or care.
 */
export function AssignmentModal({ isOpen, onClose, order, onAssigned }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={order ? `Assign ${order.orderNumber}` : ""}
      size="md"
    >
      {isOpen && order && <AssignmentPicker order={order} onAssigned={onAssigned} />}
    </Modal>
  );
}
