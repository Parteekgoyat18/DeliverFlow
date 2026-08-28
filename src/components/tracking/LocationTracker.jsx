"use client";

import { useEffect, useState } from "react";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import {
  LOCATION_CAPTURE_INTERVAL_MS,
  TRACKING_STATUS_POLL_INTERVAL_MS,
} from "@/lib/tracking";

/**
 * Background location reporting for a Delivery Executive — mounted once in
 * AppShell so it runs no matter which page they're on, not just while the
 * dashboard is open. Renders nothing but a small "sharing location"
 * indicator while active, for transparency.
 *
 * Two-level gate against tracking an off-duty executive:
 *  1. Client: this component only ever calls navigator.geolocation (which
 *     wakes the device's location hardware) after polling
 *     /delivery-executive/tracking-status and finding an active delivery —
 *     "off duty" never even reaches the geolocation API, not just "isn't
 *     sent to the server".
 *  2. Server: tracking.service.js's updateMyLocation independently
 *     re-derives "does this executive have an active delivery" from Order
 *     on every write and rejects otherwise — a defensive second layer in
 *     case this client-side gate is ever bypassed.
 *
 * Deliberately interval-based getCurrentPosition, not watchPosition — a
 * periodic low-power fix instead of continuous high-frequency tracking is
 * the concrete "battery-conscious" choice here (enableHighAccuracy: false
 * also avoids forcing a GPS-chip lock when coarser network-based
 * positioning is good enough for operational tracking).
 */
export function LocationTracker() {
  const { status, user } = useAuth();
  const [isSharing, setIsSharing] = useState(false);
  const isExecutive = status === "authenticated" && user?.role === "DELIVERY_EXECUTIVE";

  useEffect(() => {
    if (!isExecutive) return undefined;

    let ignore = false;
    let captureTimer = null;

    function captureOnce() {
      if (typeof navigator === "undefined" || !navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (ignore) return;
          api
            .post("/delivery-executive/location", {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracyMeters: position.coords.accuracy,
            })
            .then(() => {
              if (!ignore) setIsSharing(true);
            })
            .catch(() => {
              // Rate-limited (429) / no-longer-active (409) / transient
              // network failure — never surface this, the next status poll
              // corrects the tracking loop's state either way.
            });
        },
        () => {
          // Permission denied / position unavailable / timeout — silently
          // skip this cycle rather than interrupting the executive's work
          // with a location error.
        },
        { enableHighAccuracy: false, maximumAge: 20000, timeout: 15000 }
      );
    }

    function stopCapturing() {
      if (captureTimer) {
        clearInterval(captureTimer);
        captureTimer = null;
      }
      setIsSharing(false);
    }

    function startCapturing() {
      if (captureTimer) return;
      captureOnce();
      captureTimer = setInterval(captureOnce, LOCATION_CAPTURE_INTERVAL_MS);
    }

    function pollStatus() {
      api
        .get("/delivery-executive/tracking-status")
        .then(({ data }) => {
          if (ignore) return;
          if (data.hasActiveDelivery) {
            startCapturing();
          } else {
            stopCapturing();
          }
        })
        .catch(() => {
          // Couldn't confirm active-delivery state — err toward not
          // tracking rather than assuming it's still active.
          if (!ignore) stopCapturing();
        });
    }

    pollStatus();
    const statusTimer = setInterval(pollStatus, TRACKING_STATUS_POLL_INTERVAL_MS);

    return () => {
      ignore = true;
      clearInterval(statusTimer);
      stopCapturing();
    };
  }, [isExecutive]);

  if (!isSharing) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 -translate-x-1/2">
      <div className="flex items-center gap-1.5 rounded-full bg-primary/95 px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-md">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/80" />
        Sharing location for active delivery
      </div>
    </div>
  );
}
