import { ANALYTICS_RANGE } from "@/server/constants/analyticsRange";

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Resolves a preset/custom analytics range to concrete [from, to] bounds, in
 * server-local time — same convention dashboard.service.js's startOfToday()
 * already uses, kept consistent rather than introducing a second notion of
 * "day" for the same app. CUSTOM's dateFrom/dateTo are pre-validated
 * (present, ordered, within the max span) by analytics.validation.js.
 */
export function resolveAnalyticsDateRange({ range, dateFrom, dateTo }) {
  const now = new Date();

  switch (range) {
    case ANALYTICS_RANGE.TODAY:
      return { from: startOfDay(now), to: endOfDay(now) };
    case ANALYTICS_RANGE.YESTERDAY: {
      const yesterday = addDays(now, -1);
      return { from: startOfDay(yesterday), to: endOfDay(yesterday) };
    }
    case ANALYTICS_RANGE.LAST_7_DAYS:
      return { from: startOfDay(addDays(now, -6)), to: endOfDay(now) };
    case ANALYTICS_RANGE.LAST_30_DAYS:
      return { from: startOfDay(addDays(now, -29)), to: endOfDay(now) };
    case ANALYTICS_RANGE.CUSTOM:
    default:
      return { from: startOfDay(dateFrom), to: endOfDay(dateTo) };
  }
}

/**
 * The server process's local UTC offset (e.g. "+05:30"), passed to Mongo's
 * $dateToString so day-bucketed aggregates (orders/revenue by day) group by
 * the same local calendar day that resolveAnalyticsDateRange's from/to
 * boundaries use — otherwise Mongo's default UTC bucketing could split a
 * local "today" across two buckets.
 */
export function getLocalUtcOffset() {
  const offsetMinutes = -new Date().getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, "0");
  const minutes = String(abs % 60).padStart(2, "0");
  return `${sign}${hours}:${minutes}`;
}

/** Inclusive list of "YYYY-MM-DD" local-day keys between from and to. */
export function buildLocalDayKeys(from, to) {
  const keys = [];
  const cursor = startOfDay(from);
  const last = startOfDay(to);
  while (cursor <= last) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    keys.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}
