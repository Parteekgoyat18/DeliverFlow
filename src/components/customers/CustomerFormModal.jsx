"use client";

import { useRef, useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";

function emptyAddress() {
  return {
    label: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    latitude: "",
    longitude: "",
    isDefault: false,
  };
}

function customerToForm(customer) {
  return {
    name: customer?.name ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    notes: customer?.notes ?? "",
    addresses: (customer?.addresses ?? []).map((address) => ({
      label: address.label ?? "",
      line1: address.line1 ?? "",
      line2: address.line2 ?? "",
      city: address.city ?? "",
      state: address.state ?? "",
      postalCode: address.postalCode ?? "",
      latitude: address.latitude ?? "",
      longitude: address.longitude ?? "",
      isDefault: Boolean(address.isDefault),
    })),
  };
}

/**
 * Holds the actual form state. Mounted only while the modal is open (see
 * CustomerFormModal below), so every open gets a fresh instance seeded from
 * the current `customer` prop — no reset-on-reopen effect needed.
 */
function CustomerForm({ customer, onClose, onSaved }) {
  const isEdit = Boolean(customer);
  const initialForm = customerToForm(customer);
  const [form, setForm] = useState(initialForm);
  const [keys, setKeys] = useState(() => initialForm.addresses.map((_, index) => index));
  const keyCounter = useRef(initialForm.addresses.length);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field) {
    return (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  }

  function updateAddress(index, field, value) {
    setForm((f) => ({
      ...f,
      addresses: f.addresses.map((address, i) =>
        i === index ? { ...address, [field]: value } : address
      ),
    }));
  }

  function setDefaultAddress(index) {
    setForm((f) => ({
      ...f,
      addresses: f.addresses.map((address, i) => ({
        ...address,
        isDefault: i === index,
      })),
    }));
  }

  function addAddress() {
    setKeys((k) => [...k, keyCounter.current++]);
    setForm((f) => ({ ...f, addresses: [...f.addresses, emptyAddress()] }));
  }

  function removeAddress(index) {
    setKeys((k) => k.filter((_, i) => i !== index));
    setForm((f) => ({ ...f, addresses: f.addresses.filter((_, i) => i !== index) }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const payload = {
      name: form.name,
      phone: form.phone,
      email: form.email,
      notes: form.notes,
      addresses: form.addresses.map((address) => ({
        label: address.label,
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        latitude: address.latitude === "" ? undefined : Number(address.latitude),
        longitude: address.longitude === "" ? undefined : Number(address.longitude),
        isDefault: address.isDefault,
      })),
    };

    try {
      if (isEdit) {
        const { data } = await api.patch(`/customers/${customer.id}`, payload);
        onSaved(data.customer, "updated");
      } else {
        const { data } = await api.post("/customers", payload);
        onSaved(data.customer, "created");
      }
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={updateField("name")} />
        <Input
          label="Phone"
          required
          value={form.phone}
          onChange={updateField("phone")}
        />
        <div className="sm:col-span-2">
          <Input
            label="Email (optional)"
            type="email"
            value={form.email}
            onChange={updateField("email")}
          />
        </div>
      </div>

      <Textarea
        label="Notes (optional)"
        value={form.notes}
        onChange={updateField("notes")}
      />

      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Addresses
          </h3>
          <Button type="button" variant="outline" size="sm" onClick={addAddress}>
            Add address
          </Button>
        </div>

        {form.addresses.length === 0 && (
          <p className="mt-2 text-sm text-muted">
            No saved addresses yet.
          </p>
        )}

        <div className="mt-3 flex flex-col gap-4">
          {form.addresses.map((address, index) => (
            <div
              key={keys[index]}
              className="rounded-md border border-border p-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Label (optional)"
                  placeholder="Home, Work…"
                  value={address.label}
                  onChange={(e) => updateAddress(index, "label", e.target.value)}
                />
                <label className="flex items-end gap-2 pb-2.5 text-sm text-muted">
                  <input
                    type="radio"
                    name="defaultAddress"
                    checked={address.isDefault}
                    onChange={() => setDefaultAddress(index)}
                  />
                  Default address
                </label>
                <div className="sm:col-span-2">
                  <Input
                    label="Address line 1"
                    required
                    value={address.line1}
                    onChange={(e) => updateAddress(index, "line1", e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Address line 2 (optional)"
                    value={address.line2}
                    onChange={(e) => updateAddress(index, "line2", e.target.value)}
                  />
                </div>
                <Input
                  label="City"
                  required
                  value={address.city}
                  onChange={(e) => updateAddress(index, "city", e.target.value)}
                />
                <Input
                  label="State (optional)"
                  value={address.state}
                  onChange={(e) => updateAddress(index, "state", e.target.value)}
                />
                <Input
                  label="Postal code (optional)"
                  value={address.postalCode}
                  onChange={(e) => updateAddress(index, "postalCode", e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Latitude (optional)"
                    type="number"
                    step="any"
                    value={address.latitude}
                    onChange={(e) => updateAddress(index, "latitude", e.target.value)}
                  />
                  <Input
                    label="Longitude (optional)"
                    type="number"
                    step="any"
                    value={address.longitude}
                    onChange={(e) => updateAddress(index, "longitude", e.target.value)}
                  />
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeAddress(index)}
                >
                  Remove address
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEdit ? "Save changes" : "Create customer"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Handles both create and edit — `customer` (sanitized API shape) present
 * means edit. Always submits the full address list (replace semantics), so
 * there's no ambiguity between "field omitted" and "field cleared".
 */
export function CustomerFormModal({ isOpen, onClose, customer, onSaved }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={customer ? "Edit customer" : "Add customer"}
      size="lg"
    >
      <CustomerForm customer={customer} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}
