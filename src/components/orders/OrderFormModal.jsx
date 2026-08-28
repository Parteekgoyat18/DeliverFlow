"use client";

import { useId, useRef, useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CustomerPicker } from "@/components/orders/CustomerPicker";
import { formatCurrency } from "@/lib/format";

function emptyItem() {
  return { name: "", quantity: "1", unitPrice: "", notes: "" };
}

function emptyAddress() {
  return {
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    landmark: "",
    latitude: "",
    longitude: "",
  };
}

function addressFromSaved(saved) {
  return {
    line1: saved.line1 ?? "",
    line2: saved.line2 ?? "",
    city: saved.city ?? "",
    state: saved.state ?? "",
    postalCode: saved.postalCode ?? "",
    landmark: "",
    latitude: saved.latitude ?? "",
    longitude: saved.longitude ?? "",
  };
}

/**
 * Holds the actual form state. Mounted only while the modal is open (see
 * OrderFormModal below) — same split as CustomerFormModal/
 * DeliveryStaffFormModal, required by this codebase's react-hooks/refs lint
 * rule (see PROGRESS.md).
 */
function OrderForm({ onClose, onSaved }) {
  const paymentMethodId = useId();
  const [customer, setCustomer] = useState(null);
  const [address, setAddress] = useState(emptyAddress());
  const [items, setItems] = useState([emptyItem()]);
  const [itemKeys, setItemKeys] = useState([0]);
  const itemKeyCounter = useRef(1);
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function handleCustomerChange(selected) {
    setCustomer(selected);
    if (selected?.addresses?.length) {
      const preferred = selected.addresses.find((a) => a.isDefault) ?? selected.addresses[0];
      setAddress(addressFromSaved(preferred));
    }
  }

  function updateAddressField(field) {
    return (event) => setAddress((a) => ({ ...a, [field]: event.target.value }));
  }

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  }

  function addItem() {
    setItemKeys((keys) => [...keys, itemKeyCounter.current++]);
    setItems((current) => [...current, emptyItem()]);
  }

  function removeItem(index) {
    setItemKeys((keys) => keys.filter((_, i) => i !== index));
    setItems((current) => current.filter((_, i) => i !== index));
  }

  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0
  );
  const deliveryFeeNumber = Number(deliveryFee) || 0;
  const discountNumber = Number(discount) || 0;
  const total = Math.max(0, subtotal + deliveryFeeNumber - discountNumber);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (!customer) {
      setError("Select a customer.");
      return;
    }

    setIsSubmitting(true);

    const payload = {
      customerId: customer.id,
      deliveryAddress: {
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        landmark: address.landmark,
        latitude: address.latitude === "" ? undefined : Number(address.latitude),
        longitude: address.longitude === "" ? undefined : Number(address.longitude),
      },
      items: items.map((item) => ({
        name: item.name,
        quantity: Number(item.quantity) || 0,
        unitPrice: Number(item.unitPrice) || 0,
        notes: item.notes,
      })),
      deliveryFee: deliveryFeeNumber,
      discount: discountNumber,
      paymentMethod,
      notes,
    };

    try {
      const { data } = await api.post("/orders", payload);
      onSaved(data.order);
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

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Delivery address
          </h3>
          {customer?.addresses?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {customer.addresses.map((saved, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setAddress(addressFromSaved(saved))}
                  className="rounded-full border border-border px-2.5 py-1 text-xs text-muted hover:bg-accent"
                >
                  {saved.label || saved.city}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label="Address line 1"
              required
              value={address.line1}
              onChange={updateAddressField("line1")}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Address line 2 (optional)"
              value={address.line2}
              onChange={updateAddressField("line2")}
            />
          </div>
          <Input
            label="City"
            required
            value={address.city}
            onChange={updateAddressField("city")}
          />
          <Input
            label="State (optional)"
            value={address.state}
            onChange={updateAddressField("state")}
          />
          <Input
            label="Postal code (optional)"
            value={address.postalCode}
            onChange={updateAddressField("postalCode")}
          />
          <Input
            label="Landmark (optional)"
            value={address.landmark}
            onChange={updateAddressField("landmark")}
          />
          <Input
            label="Latitude (optional)"
            type="number"
            step="any"
            value={address.latitude}
            onChange={updateAddressField("latitude")}
          />
          <Input
            label="Longitude (optional)"
            type="number"
            step="any"
            value={address.longitude}
            onChange={updateAddressField("longitude")}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Items</h3>
          <Button type="button" variant="outline" size="sm" onClick={addItem}>
            Add item
          </Button>
        </div>
        <div className="mt-3 flex flex-col gap-3">
          {items.map((item, index) => (
            <div
              key={itemKeys[index]}
              className="rounded-md border border-border p-3"
            >
              <div className="grid gap-3 sm:grid-cols-[1fr_5rem_7rem]">
                <Input
                  label="Item name"
                  required
                  value={item.name}
                  onChange={(e) => updateItem(index, "name", e.target.value)}
                />
                <Input
                  label="Qty"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={item.quantity}
                  onChange={(e) => updateItem(index, "quantity", e.target.value)}
                />
                <Input
                  label="Unit price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={item.unitPrice}
                  onChange={(e) => updateItem(index, "unitPrice", e.target.value)}
                />
              </div>
              <div className="mt-3">
                <Input
                  label="Notes (optional)"
                  value={item.notes}
                  onChange={(e) => updateItem(index, "notes", e.target.value)}
                />
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-muted">
                  Subtotal:{" "}
                  {formatCurrency(
                    (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)
                  )}
                </span>
                {items.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeItem(index)}
                  >
                    Remove item
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Delivery fee"
          type="number"
          min="0"
          step="0.01"
          value={deliveryFee}
          onChange={(e) => setDeliveryFee(e.target.value)}
        />
        <Input
          label="Discount"
          type="number"
          min="0"
          step="0.01"
          value={discount}
          onChange={(e) => setDiscount(e.target.value)}
        />
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label
            htmlFor={paymentMethodId}
            className="text-sm font-medium text-foreground"
          >
            Payment method
          </label>
          <select
            id={paymentMethodId}
            className="h-10 rounded-md border border-border bg-card px-3 text-sm text-foreground"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            <option value="COD">Cash on delivery</option>
            <option value="ONLINE">Online payment</option>
          </select>
        </div>
      </div>

      <Card className="p-4">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between text-muted">
            <dt>Subtotal</dt>
            <dd>{formatCurrency(subtotal)}</dd>
          </div>
          <div className="flex justify-between text-muted">
            <dt>Delivery fee</dt>
            <dd>{formatCurrency(deliveryFeeNumber)}</dd>
          </div>
          <div className="flex justify-between text-muted">
            <dt>Discount</dt>
            <dd>-{formatCurrency(discountNumber)}</dd>
          </div>
          <div className="flex justify-between border-t border-border pt-1.5 font-semibold text-foreground">
            <dt>Total</dt>
            <dd>{formatCurrency(total)}</dd>
          </div>
        </dl>
      </Card>

      <Textarea label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          Create order
        </Button>
      </div>
    </form>
  );
}

export function OrderFormModal({ isOpen, onClose, onSaved }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create order" size="lg">
      <OrderForm onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}
