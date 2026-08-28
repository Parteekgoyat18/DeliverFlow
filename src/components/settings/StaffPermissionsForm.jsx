"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";
import { STAFF_PERMISSION_FIELDS } from "@/lib/businessSettings";

export function StaffPermissionsForm({ staffPermissions, canEdit, onSaved, onDirtyChange }) {
  const toast = useToast();
  const [form, setForm] = useState({ ...staffPermissions });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function toggle(key) {
    return (value) => {
      setForm((f) => ({ ...f, [key]: value }));
      onDirtyChange?.(true);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const { data } = await api.patch("/businesses/me/staff-permissions", form);
      onSaved(data.staffPermissions);
      toast.success("Staff permissions updated.");
      onDirtyChange?.(false);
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
      <p className="text-sm text-muted">
        Controls what Business Managers can do. Business Owners always have full access,
        and these capabilities can never be granted to a Manager beyond what&rsquo;s
        enabled here.
      </p>

      <fieldset
        disabled={!canEdit}
        className="flex flex-col divide-y divide-border"
      >
        {STAFF_PERMISSION_FIELDS.map(({ key, label, description }) => (
          <Switch
            key={key}
            label={label}
            description={description}
            checked={Boolean(form[key])}
            onChange={toggle(key)}
          />
        ))}
      </fieldset>

      {error && <p className="text-sm text-danger">{error}</p>}

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            Save staff permissions
          </Button>
        </div>
      )}
    </form>
  );
}
