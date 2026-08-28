// Client-safe mirror of server/constants/tracking.js — kept separate so the
// browser bundle never pulls in server-only code for a couple of interval
// constants (same reasoning as lib/orderStatus.js, lib/otp.js).

// How often LocationTracker.jsx attempts a location capture while the
// executive has an active delivery. Deliberately well above the server's
// LOCATION_MIN_INTERVAL_SECONDS (20s) so normal operation never hits the
// server's rate limit — the interval itself *is* the battery-conscious
// choice (a periodic low-power fix, not continuous GPS tracking via
// watchPosition).
export const LOCATION_CAPTURE_INTERVAL_MS = 30_000;

// How often LocationTracker.jsx polls "do I currently have an active
// delivery" — cheap and frequent enough that tracking starts/stops close to
// when an order is actually assigned/completed, without being its own drain.
export const TRACKING_STATUS_POLL_INTERVAL_MS = 30_000;

// How often the manager-facing Live Tracking page refetches. Not a
// real-time push feed (no sockets — see LiveTrackingPage.jsx), just a
// reasonably fresh snapshot.
export const LIVE_TRACKING_POLL_INTERVAL_MS = 15_000;

export const LOCATION_STALE_AFTER_MINUTES = 5;
