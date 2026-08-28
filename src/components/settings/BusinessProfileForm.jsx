"use client";

import { useState } from "react";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { BUSINESS_TYPES, BUSINESS_TYPE_LABELS } from "@/lib/businessTypes";

function profileToForm(profile) {
  const address = profile.address ?? {};
  return {
    name: profile.name ?? "",
    businessType: profile.businessType ?? "OTHER",
    logoUrl: profile.logoUrl ?? "",
    website: profile.website ?? "",
    phone: profile.phone ?? "",
    email: profile.email ?? "",
    line1: address.line1 ?? "",
    line2: address.line2 ?? "",
    city: address.city ?? "",
    state: address.state ?? "",
    postalCode: address.postalCode ?? "",
    latitude: address.latitude != null ? String(address.latitude) : "",
    longitude: address.longitude != null ? String(address.longitude) : "",
  };
}

export function BusinessProfileForm({ profile, canEdit, onSaved, onDirtyChange }) {
  const toast = useToast();
  const [form, setForm] = useState(profileToForm(profile));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function updateField(field) {
    return (event) => {
      setForm((f) => ({ ...f, [field]: event.target.value }));
      onDirtyChange?.(true);
    };
  }

  const hasAddressInput = Boolean(
    form.line1 || form.line2 || form.city || form.state || form.postalCode
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (hasAddressInput && (!form.line1.trim() || !form.city.trim())) {
      setError("Address line and city are required if you enter any address details.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: form.name,
        businessType: form.businessType,
        logoUrl: form.logoUrl,
        website: form.website,
        phone: form.phone,
        email: form.email,
        address: hasAddressInput
          ? {
              line1: form.line1,
              line2: form.line2 || undefined,
              city: form.city,
              state: form.state || undefined,
              postalCode: form.postalCode || undefined,
              latitude: form.latitude === "" ? undefined : Number(form.latitude),
              longitude: form.longitude === "" ? undefined : Number(form.longitude),
            }
          : null,
      };
      const { data } = await api.patch("/businesses/me/profile", payload);
      onSaved(data.profile);
      toast.success("Business profile updated.");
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
            label="Business name"
            required
            value={form.name}
            onChange={updateField("name")}
          />
          <Select
            label="Business type"
            value={form.businessType}
            onChange={updateField("businessType")}
          >
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {BUSINESS_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
          <Input label="Phone" value={form.phone} onChange={updateField("phone")} />
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={updateField("email")}
          />
          <Input
            label="Logo URL"
            type="url"
            placeholder="https://…"
            value={form.logoUrl}
            onChange={updateField("logoUrl")}
          />
          <Input
            label="Website"
            type="url"
            placeholder="https://…"
            value={form.website}
            onChange={updateField("website")}
          />
        </div>

        <div className="border-t border-border pt-4">
          <h3 className="text-sm font-medium text-foreground">Address</h3>
          <p className="mt-1 text-xs text-muted">
            Latitude/longitude, if set, are used as the business location for the
            &ldquo;maximum delivery distance&rdquo; check in Delivery Settings.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Address line"
                value={form.line1}
                onChange={updateField("line1")}
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Address line 2 (optional)"
                value={form.line2}
                onChange={updateField("line2")}
              />
            </div>
            <Input label="City" value={form.city} onChange={updateField("city")} />
            <Input label="State" value={form.state} onChange={updateField("state")} />
            <Input
              label="Postal code"
              value={form.postalCode}
              onChange={updateField("postalCode")}
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Latitude (optional)"
                type="number"
                step="any"
                value={form.latitude}
                onChange={updateField("latitude")}
              />
              <Input
                label="Longitude (optional)"
                type="number"
                step="any"
                value={form.longitude}
                onChange={updateField("longitude")}
              />
            </div>
          </div>
        </div>
      </fieldset>

      {error && <p className="text-sm text-danger">{error}</p>}

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            Save profile
          </Button>
        </div>
      )}
    </form>
  );
}
