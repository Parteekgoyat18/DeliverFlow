"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";
import { NOTIFICATION_PREFERENCE_FIELDS } from "@/lib/businessSettings";

function settingsToForm(settings) {
  return {
    deliveryFee: String(settings.deliveryFee ?? 0),
    maxDeliveryDistanceKm:
      settings.maxDeliveryDistanceKm != null
        ? String(settings.maxDeliveryDistanceKm)
        : "",
    codEnabled: settings.codEnabled,
    onlinePaymentEnabled: settings.onlinePaymentEnabled,
    otpRequired: settings.otpRequired,
    photoRequired: settings.photoRequired,
    signatureRequired: settings.signatureRequired,
    customerNotificationPreferences: { ...settings.customerNotificationPreferences },
  };
}

export function DeliverySettingsForm({ deliverySettings, canEdit, onSaved, onDirtyChange }) {
  const toast = useToast();
  const [form, setForm] = useState(settingsToForm(deliverySettings));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field) {
    return (event) => {
      setForm((f) => ({ ...f, [field]: event.target.value }));
      onDirtyChange?.(true);
    };
  }

  function toggle(field) {
    return (value) => {
      setForm((f) => ({ ...f, [field]: value }));
      onDirtyChange?.(true);
    };
  }

  function toggleNotification(key) {
    return (value) => {
      setForm((f) => ({
        ...f,
        customerNotificationPreferences: {
          ...f.customerNotificationPreferences,
          [key]: value,
        },
      }));
      onDirtyChange?.(true);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const payload = {
        deliveryFee: Number(form.deliveryFee || 0),
        maxDeliveryDistanceKm:
          form.maxDeliveryDistanceKm === "" ? null : Number(form.maxDeliveryDistanceKm),
        codEnabled: form.codEnabled,
        onlinePaymentEnabled: form.onlinePaymentEnabled,
        otpRequired: form.otpRequired,
        photoRequired: form.photoRequired,
        signatureRequired: form.signatureRequired,
        customerNotificationPreferences: form.customerNotificationPreferences,
      };
      const { data } = await api.patch("/businesses/me/delivery-settings", payload);
      onSaved(data.deliverySettings);
      toast.success("Delivery settings updated.");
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Delivery fee"
            type="number"
            min="0"
            step="0.01"
            value={form.deliveryFee}
            onChange={updateField("deliveryFee")}
            helperText="Used as the default delivery fee for new orders."
          />
          <Input
            label="Maximum delivery distance (km)"
            type="number"
            min="0"
            step="0.1"
            placeholder="No limit"
            value={form.maxDeliveryDistanceKm}
            onChange={updateField("maxDeliveryDistanceKm")}
            helperText="Only enforced if the business address has coordinates set (Profile tab)."
          />
        </div>

        <div className="border-t border-border pt-2">
          <h3 className="mb-1 text-sm font-medium text-foreground">
            Payment methods
          </h3>
          <Switch
            label="Cash on Delivery"
            description="Allow customers to pay with cash on delivery."
            checked={form.codEnabled}
            onChange={toggle("codEnabled")}
          />
          <Switch
            label="Online payment"
            description="Allow customers to pay online via the payment gateway."
            checked={form.onlinePaymentEnabled}
            onChange={toggle("onlinePaymentEnabled")}
          />
        </div>

        <div className="border-t border-border pt-2">
          <h3 className="mb-1 text-sm font-medium text-foreground">
            Proof of delivery
          </h3>
          <Switch
            label="Require delivery OTP"
            description="Executives must verify a code with the customer before completing delivery."
            checked={form.otpRequired}
            onChange={toggle("otpRequired")}
          />
          <Switch
            label="Require delivery photo"
            checked={form.photoRequired}
            onChange={toggle("photoRequired")}
          />
          <Switch
            label="Require signature"
            checked={form.signatureRequired}
            onChange={toggle("signatureRequired")}
          />
        </div>

        <div className="border-t border-border pt-2">
          <h3 className="mb-1 text-sm font-medium text-foreground">
            Customer notifications
          </h3>
          <p className="mb-1 text-xs text-muted">
            Which events a customer with portal access is notified about.
          </p>
          {NOTIFICATION_PREFERENCE_FIELDS.map(({ key, label }) => (
            <Switch
              key={key}
              label={label}
              checked={Boolean(form.customerNotificationPreferences[key])}
              onChange={toggleNotification(key)}
            />
          ))}
        </div>
      </fieldset>

      {error && <p className="text-sm text-danger">{error}</p>}

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            Save delivery settings
          </Button>
        </div>
      )}
    </form>
  );
}
