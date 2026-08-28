"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { PhotoCapture } from "@/components/proofOfDelivery/PhotoCapture";
import { SignaturePad } from "@/components/proofOfDelivery/SignaturePad";

const FIELD_OPTIONS = [
  { value: "gpsCoordinates", label: "GPS location" },
  { value: "photoStorageKey", label: "Delivery photo" },
  { value: "signatureStorageKey", label: "Customer signature" },
];

/**
 * The authorized administrative correction process this feature requires —
 * Business Owner/Manager only (route-enforced via withRole; this modal is
 * only ever rendered behind that same role check in OrderDetail.jsx).
 * Proof fields are otherwise immutable once a delivery is completed, so
 * this is the one remaining way to fix a mistake, and it always requires a
 * recorded reason (server-enforced minimum length too).
 */
export function ProofCorrectionModal({ isOpen, onClose, orderId, onCorrected }) {
  const [field, setField] = useState("gpsCoordinates");
  const [reason, setReason] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [imageDataUri, setImageDataUri] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const canSubmit =
    reason.trim().length >= 10 &&
    (field === "gpsCoordinates"
      ? latitude !== "" && longitude !== ""
      : Boolean(imageDataUri));

  async function handleSubmit() {
    setIsSubmitting(true);
    setError(null);
    try {
      const payload =
        field === "gpsCoordinates"
          ? { field, reason, latitude: Number(latitude), longitude: Number(longitude) }
          : { field, reason, imageDataUri };
      const { data } = await api.post(`/orders/${orderId}/proof/correction`, payload);
      onCorrected(data.order);
      onClose();
    } catch (submitError) {
      setError(submitError.message || "Couldn't save this correction. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Correct proof of delivery"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} isLoading={isSubmitting} disabled={!canSubmit}>
            Save correction
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          This delivery is already complete — corrections are recorded in an audit trail
          visible on this order.
        </p>

        <Select
          label="Field to correct"
          value={field}
          onChange={(event) => {
            setField(event.target.value);
            setImageDataUri(null);
          }}
        >
          {FIELD_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        {field === "gpsCoordinates" ? (
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude"
              type="number"
              step="any"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
            />
            <Input
              label="Longitude"
              type="number"
              step="any"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
            />
          </div>
        ) : field === "photoStorageKey" ? (
          <PhotoCapture onCapture={setImageDataUri} disabled={isSubmitting} />
        ) : (
          <SignaturePad onCapture={setImageDataUri} disabled={isSubmitting} />
        )}

        <Textarea
          label="Reason for this correction"
          placeholder="Explain why this needs to change (minimum 10 characters)"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />

        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
