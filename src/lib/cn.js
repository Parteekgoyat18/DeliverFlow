/**
 * Minimal className combiner (falsy values dropped, no dependency needed
 * for the handful of conditional classes the UI kit uses).
 */
export function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}
