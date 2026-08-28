"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";

function settingsToForm(settings) {
  return {
    orderNumberPrefix: settings.orderNumberPrefix ?? "ORD",
    orderNumberPadding: String(settings.orderNumberPadding ?? 5),
    minOrderAmount: String(settings.minOrderAmount ?? 0),
    cancellationWindowMinutes:
      settings.cancellationWindowMinutes != null
        ? String(settings.cancellationWindowMinutes)
        : "",
    disallowCancellationAfterDispatch: settings.disallowCancellationAfterDispatch,
    maxRetryAttempts:
      settings.maxRetryAttempts != null ? String(settings.maxRetryAttempts) : "",
  };
}

export function OrderSettingsForm({ orderSettings, canEdit, onSaved, onDirtyChange }) {
  const toast = useToast();
  const [form, setForm] = useState(settingsToForm(orderSettings));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field) {
    return (event) => {
      setForm((f) => ({ ...f, [field]: event.target.value }));
      onDirtyChange?.(true);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const payload = {
        orderNumberPrefix: form.orderNumberPrefix,
        orderNumberPadding: Number(form.orderNumberPadding || 5),
        minOrderAmount: Number(form.minOrderAmount || 0),
        cancellationWindowMinutes:
          form.cancellationWindowMinutes === ""
            ? null
            : Number(form.cancellationWindowMinutes),
        disallowCancellationAfterDispatch: form.disallowCancellationAfterDispatch,
        maxRetryAttempts:
          form.maxRetryAttempts === "" ? null : Number(form.maxRetryAttempts),
      };
      const { data } = await api.patch("/businesses/me/order-settings", payload);
      onSaved(data.orderSettings);
      toast.success("Order settings updated.");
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
      <fieldset disabled={!canEdit} className="flex flex-col gap-5">
        <div>
          <h3 className="mb-2 text-sm font-medium text-foreground">
            Order numbering
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Prefix"
              value={form.orderNumberPrefix}
              onChange={updateField("orderNumberPrefix")}
              helperText='e.g. "ORD" produces order numbers like ORD-00001.'
            />
            <Input
              label="Number of digits"
              type="number"
              min="3"
              max="10"
              value={form.orderNumberPadding}
              onChange={updateField("orderNumberPadding")}
            />
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <Input
            label="Minimum order amount"
            type="number"
            min="0"
            step="0.01"
            value={form.minOrderAmount}
            onChange={updateField("minOrderAmount")}
            helperText="Orders below this total amount are rejected."
          />
        </div>

        <div className="border-t border-border pt-4">
          <h3 className="mb-2 text-sm font-medium text-foreground">
            Cancellation rules
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Cancellation window (minutes)"
              type="number"
              min="0"
              placeholder="No limit"
              value={form.cancellationWindowMinutes}
              onChange={updateField("cancellationWindowMinutes")}
              helperText="Orders can only be cancelled within this many minutes of being placed."
            />
          </div>
          <Switch
            label="Disallow cancellation after dispatch"
            description="Once a delivery executive is out for delivery, the order can no longer be cancelled."
            checked={form.disallowCancellationAfterDispatch}
            onChange={(value) => {
              setForm((f) => ({ ...f, disallowCancellationAfterDispatch: value }));
              onDirtyChange?.(true);
            }}
          />
        </div>

        <div className="border-t border-border pt-4">
          <h3 className="mb-2 text-sm font-medium text-foreground">
            Retry rules
          </h3>
          <Input
            label="Maximum retry attempts"
            type="number"
            min="1"
            placeholder="Unlimited"
            value={form.maxRetryAttempts}
            onChange={updateField("maxRetryAttempts")}
            helperText="Once a failed delivery reaches this many attempts, it can no longer be retried — only cancelled."
          />
        </div>
      </fieldset>

      {error && <p className="text-sm text-danger">{error}</p>}

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            Save order settings
          </Button>
        </div>
      )}
    </form>
  );
}
