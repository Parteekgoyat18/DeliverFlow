// Chart mark colors, keyed by this app's existing semantic roles (see
// StatCard's ACCENT_CLASSES and lib/orderStatus.js's *_BADGE_VARIANTS) —
// reusing those roles rather than a separate chart-only palette keeps
// "Delivered" the same color in a Badge and in a chart everywhere on the
// page. Validated with dataviz's scripts/validate_palette.js as
// [emerald-600, amber-600, red-700, blue-600] (light) / [emerald-600,
// amber-600, red-700, blue-500] (dark) — all four checks pass, aside from a
// CVD warn-band pair (amber↔emerald, ΔE 7.9) that's within the "legal with
// secondary encoding" floor, satisfied here because every chart also
// direct-labels or legends each series (never color alone). Dark mode
// intentionally keeps the same emerald/amber/red steps as light rather than
// Badge's lighter -400/-300 (those read as pale washes against a near-black
// chart surface); only blue steps down (600 → 500) to hold its own contrast.
export const CHART_VARIANT_CLASS = {
  neutral: "text-zinc-500 dark:text-zinc-400",
  info: "text-blue-600 dark:text-blue-500",
  success: "text-emerald-600",
  warning: "text-amber-600",
  danger: "text-red-700",
};
