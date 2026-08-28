// Server-side minimum spacing between accepted location writes for a single
// delivery executive — enforced in tracking.service.js regardless of what
// the client claims to be doing, so a misbehaving/tampered client can never
// spam location writes. The client's own capture interval (lib/tracking.js)
// is set comfortably above this so it never trips it under normal operation.
export const LOCATION_MIN_INTERVAL_SECONDS = 20;

// Background/low-power location fixes (Wi-Fi/cell-tower positioning, used
// deliberately for battery reasons — see LocationTracker.jsx) are naturally
// coarser than the high-accuracy GPS fix required for proof-of-delivery
// (proofOfDelivery.js's GPS_MAX_ACCURACY_METERS = 100m). This cap only
// exists to reject obviously-unusable readings (e.g. a stale IP-geolocation
// fallback spanning tens of kilometers), not to demand precision.
export const LOCATION_MAX_ACCURACY_METERS = 1000;

// A reading older than this is flagged "stale" in the manager-facing live
// tracking view rather than presented as current — this is what "do not
// claim real-time precision" means concretely: the UI always shows the age
// of the reading and visibly distrusts it once it's this old.
export const LOCATION_STALE_AFTER_MINUTES = 5;
