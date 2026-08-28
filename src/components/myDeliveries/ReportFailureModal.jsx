"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PhotoCapture } from "@/components/proofOfDelivery/PhotoCapture";
import { GpsCaptureButton } from "@/components/proofOfDelivery/GpsCaptureButton";
import {
  DELIVERY_ATTEMPT_REASON_LABELS,
  DELIVERY_ATTEMPT_REASON_VALUES,
  DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES,
} from "@/lib/deliveryAttempt";

// Only mounted while the modal is open (same fresh-mount-per-open pattern as
// AssignmentModal/CustomerFormModal — required by this codebase's
// react-hooks/set-state-in-effect + react-hooks/refs lint rules, see
// PROGRESS.md) — every open starts from a genuinely clean form.
function ReportFailureForm({ orderId, onReported, onClose }) {
  const [reason, setReason] = useState(DELIVERY_ATTEMPT_REASON_VALUES[0]);
  const [notes, setNotes] = useState("");
  const [evidenceImageDataUri, setEvidenceImageDataUri] = useState(null);
  const [location, setLocation] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const notesRequired = DELIVERY_ATTEMPT_REASONS_REQUIRING_NOTES.includes(reason);
  const notesInvalid = notesRequired && notes.trim().length < 5;

  async function handleSubmit(event) {
    event.preventDefault();
    if (notesInvalid) {
      setSubmitError("Please describe what happened (at least 5 characters).");
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const { data } = await api.post(
        `/delivery-executive/deliveries/${orderId}/report-failure`,
        {
          reason,
          notes: notes.trim() || undefined,
          evidenceImageDataUri: evidenceImageDataUri || undefined,
          latitude: location?.latitude,
          longitude: location?.longitude,
          accuracyMeters: location?.accuracyMeters,
        }
      );
      onReported(data.order);
    } catch (error) {
      setSubmitError(error.message || "Couldn't report this delivery. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Select
        label="Reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        disabled={isSubmitting}
      >
        {DELIVERY_ATTEMPT_REASON_VALUES.map((value) => (
          <option key={value} value={value}>
            {DELIVERY_ATTEMPT_REASON_LABELS[value]}
          </option>
        ))}
      </Select>

      <Textarea
        label={`Notes${notesRequired ? " (required)" : " (optional)"}`}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder={
          notesRequired
            ? "Describe what happened…"
            : "Any extra detail for the office (optional)…"
        }
        disabled={isSubmitting}
        error={notesInvalid ? "At least 5 characters" : undefined}
      />

      <div>
        <p className="mb-1.5 text-sm font-medium text-foreground">
          Photo evidence (optional)
        </p>
        <PhotoCapture disabled={isSubmitting} onCapture={setEvidenceImageDataUri} />
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium text-foreground">
          Location (optional)
        </p>
        <GpsCaptureButton
          disabled={isSubmitting}
          captured={Boolean(location)}
          onCapture={setLocation}
        />
        {location && (
          <p className="mt-1 text-xs text-muted">
            Captured {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </p>
        )}
      </div>

      {submitError && (
        <p className="text-sm text-danger">{submitError}</p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" isLoading={isSubmitting}>
          Report failed delivery
        </Button>
      </div>
    </form>
  );
}

/**
 * Delivery Executive reporting a failed delivery — only rendered while the
 * order is OUT_FOR_DELIVERY or ARRIVED (enforced again server-side by
 * reportDeliveryFailure, this is just the UI gate). Reuses the same
 * PhotoCapture/GpsCaptureButton components Proof of Delivery already
 * verified live, so evidence capture behaves identically to the delivered
 * flow the executive is already familiar with.
 */
export function ReportFailureModal({ isOpen, onClose, orderId, onReported }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Report failed delivery" size="md">
      {isOpen && (
        <ReportFailureForm orderId={orderId} onReported={onReported} onClose={onClose} />
      )}
    </Modal>
  );
}
