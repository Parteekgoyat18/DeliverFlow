"use client";

import { useEffect, useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { CustomerPicker } from "@/components/orders/CustomerPicker";

/**
 * Holds the actual form state. Mounted only while the modal is open — same
 * fresh-mount-per-open split as OrderFormModal/CustomerFormModal, required
 * by this codebase's react-hooks/refs lint rule (see PROGRESS.md).
 */
function ComplaintForm({ onClose, onSaved }) {
  const [customer, setCustomer] = useState(null);
  const [orderOptions, setOrderOptions] = useState([]);
  const [orderId, setOrderId] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // No fetch (and no setState) at all when no customer is selected — the
  // order picker below is hidden in that case, so there's nothing to reset.
  // Every setState here happens inside .then()/.catch(), never synchronously
  // in the effect body (react-hooks/set-state-in-effect, see CustomerPicker).
  useEffect(() => {
    if (!customer) return;
    let ignore = false;
    api
      .get(`/customers/${customer.id}/orders`, { params: { limit: 50 } })
      .then(({ data }) => {
        if (!ignore) setOrderOptions(data.orders);
      })
      .catch(() => {
        if (!ignore) setOrderOptions([]);
      });
    return () => {
      ignore = true;
    };
  }, [customer]);

  function handleCustomerChange(selected) {
    setCustomer(selected);
    setOrderId("");
    setOrderOptions([]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (!customer) {
      setError("Select a customer.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data } = await api.post("/complaints", {
        customerId: customer.id,
        orderId: orderId || undefined,
        description,
      });
      onSaved(data.complaint);
    } catch (err) {
      setError(
        err.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : err.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <CustomerPicker value={customer} onChange={handleCustomerChange} />

      {customer && orderOptions.length > 0 && (
        <Select
          label="Related order (optional)"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
        >
          <option value="">No specific order</option>
          {orderOptions.map((order) => (
            <option key={order.id} value={order.id}>
              {order.orderNumber}
            </option>
          ))}
        </Select>
      )}

      <Textarea
        label="Complaint"
        required
        rows={5}
        placeholder='Describe what happened, e.g. "My package arrived damaged and the box was completely crushed."'
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <p className="-mt-3 text-xs text-muted">
        AI will automatically classify this complaint&rsquo;s category, priority, and
        sentiment, and suggest a next action.
      </p>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          Log complaint
        </Button>
      </div>
    </form>
  );
}

export function ComplaintFormModal({ isOpen, onClose, onSaved }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Log a complaint" size="lg">
      <ComplaintForm onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}
