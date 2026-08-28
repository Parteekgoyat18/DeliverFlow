"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

function staffToForm(staff) {
  return {
    name: staff?.name ?? "",
    phone: staff?.phone ?? "",
    email: staff?.email ?? "",
    password: "",
    employeeCode: staff?.employeeCode ?? "",
    profilePhotoUrl: staff?.profilePhotoUrl ?? "",
    joinedAt: staff?.joinedAt ? staff.joinedAt.slice(0, 10) : "",
  };
}

/**
 * Holds the actual form state. Mounted only while the modal is open (see
 * DeliveryStaffFormModal below), so every open gets a fresh instance seeded
 * from the current `staff` prop — no reset-on-reopen effect needed (see
 * CustomerFormModal for why: react-hooks/refs rejects that pattern here).
 */
function DeliveryStaffForm({ staff, onClose, onSaved }) {
  const isEdit = Boolean(staff);
  const [form, setForm] = useState(staffToForm(staff));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field) {
    return (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (isEdit) {
        const payload = {
          name: form.name,
          phone: form.phone,
          email: form.email,
          employeeCode: form.employeeCode,
          profilePhotoUrl: form.profilePhotoUrl,
          joinedAt: form.joinedAt || undefined,
        };
        const { data } = await api.patch(`/delivery-staff/${staff.id}`, payload);
        onSaved(data.deliveryExecutive, "updated");
      } else {
        const payload = {
          name: form.name,
          phone: form.phone,
          email: form.email,
          password: form.password,
          employeeCode: form.employeeCode,
          profilePhotoUrl: form.profilePhotoUrl || undefined,
          joinedAt: form.joinedAt || undefined,
        };
        const { data } = await api.post("/delivery-staff", payload);
        onSaved(data.deliveryExecutive, "created");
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
        <Input
          label="Full name"
          required
          value={form.name}
          onChange={updateField("name")}
        />
        <Input
          label="Employee / reference ID"
          required
          value={form.employeeCode}
          onChange={updateField("employeeCode")}
        />
        <Input
          label="Phone"
          required
          value={form.phone}
          onChange={updateField("phone")}
        />
        <Input
          label="Email"
          type="email"
          required
          value={form.email}
          onChange={updateField("email")}
        />
        {!isEdit && (
          <Input
            label="Temporary password"
            type="password"
            required
            helperText="At least 8 characters with a letter and a number. Share this with the executive so they can log in."
            value={form.password}
            onChange={updateField("password")}
          />
        )}
        <Input
          label="Joining date"
          type="date"
          value={form.joinedAt}
          onChange={updateField("joinedAt")}
        />
        <div className="sm:col-span-2">
          <Input
            label="Profile photo URL (optional)"
            type="url"
            placeholder="https://…"
            value={form.profilePhotoUrl}
            onChange={updateField("profilePhotoUrl")}
          />
        </div>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEdit ? "Save changes" : "Add delivery executive"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Handles both create and edit — `staff` (sanitized API shape) present
 * means edit. Create additionally collects a temporary password: there's
 * no invite/email infra in this app yet, so the owner/manager sets initial
 * credentials directly (mirrors registerBusinessOwner), and the executive
 * logs in immediately through the existing /login page.
 */
export function DeliveryStaffFormModal({ isOpen, onClose, staff, onSaved }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={staff ? "Edit delivery executive" : "Add delivery executive"}
      size="lg"
    >
      <DeliveryStaffForm staff={staff} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}
