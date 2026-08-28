"use client";

import { useEffect, useId, useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { EmptyState } from "@/components/ui/EmptyState";

// Only mounted while the modal is open (same fresh-mount-per-open pattern as
// AssignmentModal) — fetches its own executive list on every open so
// availability/active-count are current, needs no reset effect.
function RetryDeliveryForm({ order, onRetried, onClose }) {
  const [state, setState] = useState({
    status: "loading",
    executives: null,
    error: null,
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [deliveryStaffId, setDeliveryStaffId] = useState(
    order.currentDeliveryStaffId ?? ""
  );
  const [scheduledAt, setScheduledAt] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const executiveSelectId = useId();

  useEffect(() => {
    let ignore = false;
    api
      .get("/delivery-staff/available")
      .then(({ data }) => {
        if (ignore) return;
        setState({ status: "ready", executives: data.deliveryExecutives, error: null });
        if (!deliveryStaffId && data.deliveryExecutives[0]) {
          setDeliveryStaffId(data.deliveryExecutives[0].id);
        }
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", executives: null, error });
      });
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetch on mount + manual retry via reloadKey, matches AssignmentModal's own picker
  }, [reloadKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const { data } = await api.post(`/orders/${order.id}/retry`, {
        deliveryStaffId: deliveryStaffId || undefined,
        // A datetime-local input has no timezone designator — resolve it to
        // a real instant in the browser's own timezone before sending, so
        // the server (which may run in a different timezone) doesn't
        // reinterpret the same digits as its own local time.
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        note: note.trim() || undefined,
      });
      onRetried(data.order);
    } catch (error) {
      setSubmitError(error.message || "Couldn't schedule the retry. Please try again.");
    } finally {
      setIsSubmitting(false);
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
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (state.executives.length === 0) {
    return (
      <EmptyState
        title="No available delivery executives"
        description="Activate a delivery executive before retrying this delivery."
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor={executiveSelectId}
          className="mb-1.5 block text-sm font-medium text-foreground"
        >
          Delivery executive
        </label>
        <select
          id={executiveSelectId}
          className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground"
          value={deliveryStaffId}
          onChange={(e) => setDeliveryStaffId(e.target.value)}
          disabled={isSubmitting}
        >
          {state.executives.map((exec) => (
            <option key={exec.id} value={exec.id}>
              {exec.name}
              {exec.id === order.currentDeliveryStaffId ? " (current)" : ""} —{" "}
              {exec.activeDeliveryCount} active
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted">
          Leave the current executive selected to retry as-is, or pick someone else to
          reassign.
        </p>
      </div>

      <div>
        <Input
          label="Scheduled for (optional)"
          type="datetime-local"
          value={scheduledAt}
          onChange={(e) => setScheduledAt(e.target.value)}
          disabled={isSubmitting}
        />
        <p className="mt-1 text-xs text-muted">
          Recorded for reference only — the executive still starts the delivery themselves
          when ready.
        </p>
      </div>

      <Textarea
        label="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Any context for this retry…"
        disabled={isSubmitting}
      />

      {submitError && (
        <p className="text-sm text-danger">{submitError}</p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          Retry delivery
        </Button>
      </div>
    </form>
  );
}

/**
 * Business Owner/Manager retrying a DELIVERY_ATTEMPTED order — covers both
 * "schedule retry" and "reassign delivery executive" in one form (the
 * backend's retryDelivery decides which based on whether the picked
 * executive differs from the current one), same consolidation rationale as
 * AssignmentModal covering both first-assign and reassign.
 */
export function RetryDeliveryModal({ isOpen, onClose, order, onRetried }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={order ? `Retry ${order.orderNumber}` : ""}
      size="md"
    >
      {isOpen && order && (
        <RetryDeliveryForm order={order} onRetried={onRetried} onClose={onClose} />
      )}
    </Modal>
  );
}
