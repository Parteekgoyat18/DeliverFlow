// Shared by every analytics chart — kept tiny and dependency-free since
// there's no charting library in this app (see package.json).

/** Rounds up to a "clean" axis max (1/2/5/10 × a power of ten). */
export function niceMax(value) {
  if (!value || value <= 0) return 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function formatCompactNumber(value) {
  return new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value ?? 0);
}

// Axis-tick-only compact currency — lib/format.js's formatCurrency stays the
// full (non-compact) format used everywhere else in the app.
export function formatCompactCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value ?? 0);
}

/**
 * `dateKey` is a local "YYYY-MM-DD" string (analytics.service.js's
 * buildLocalDayKeys) — parsed via the local Date constructor, never
 * `new Date(dateKey)`, which the spec treats as UTC midnight and can render
 * a day off in either direction depending on the viewer's own offset.
 */
export function formatChartDay(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}
