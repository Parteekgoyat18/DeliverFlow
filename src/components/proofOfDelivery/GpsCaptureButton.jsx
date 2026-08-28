"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

function describeGeolocationError(error) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Location access was denied — enable it in your browser/device settings to continue.";
    case error.POSITION_UNAVAILABLE:
      return "Couldn't determine your location — move to an open area and try again.";
    case error.TIMEOUT:
      return "Location request timed out — try again.";
    default:
      return "Couldn't get your location — try again.";
  }
}

/**
 * Explicit tap-triggered GPS capture — never fires automatically on mount,
 * since a geolocation permission prompt with no user gesture behind it is
 * often auto-blocked by the browser and is confusing either way. The
 * server independently re-validates accuracy/plausibility and stamps its
 * own capture time (deliveryExecution.service.js) — this component just
 * surfaces what the device reports.
 */
export function GpsCaptureButton({ onCapture, disabled, captured }) {
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState(null);

  function capture() {
    if (!("geolocation" in navigator)) {
      setError("Geolocation isn't supported on this device.");
      return;
    }
    setIsLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        onCapture({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
        });
      },
      (geoError) => {
        setIsLocating(false);
        setError(describeGeolocationError(geoError));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        isLoading={isLocating}
        disabled={disabled}
        onClick={capture}
      >
        {captured ? "Recapture GPS location" : "Capture GPS location"}
      </Button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
