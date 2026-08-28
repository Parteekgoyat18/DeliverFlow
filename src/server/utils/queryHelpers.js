/**
 * Shared list-query building blocks — pagination, date/number ranges, and an
 * allowlisted sort-option builder. Previously `buildPagination`/`escapeRegex`
 * were copy-pasted independently into order/customer/deliveryStaff/payment/
 * invoice/notification/auditLog.service.js; consolidated here so every list
 * endpoint behaves consistently (e.g. the date-range end-of-day bump) and
 * `sortBy`/`sortOrder` can never reach a Mongoose `.sort()` call unvalidated.
 */

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildPagination(page, limit, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

/**
 * `dateTo` is bumped to the end of that calendar day (23:59:59.999) so a
 * date-range filter is inclusive of its whole end date, not just midnight.
 */
export function buildDateRangeFilter(dateFrom, dateTo) {
  if (!dateFrom && !dateTo) return undefined;
  const range = {};
  if (dateFrom) range.$gte = dateFrom;
  if (dateTo) {
    const endOfDay = new Date(dateTo);
    endOfDay.setHours(23, 59, 59, 999);
    range.$lte = endOfDay;
  }
  return range;
}

export function buildNumberRangeFilter(min, max) {
  if (min == null && max == null) return undefined;
  const range = {};
  if (min != null) range.$gte = min;
  if (max != null) range.$lte = max;
  return range;
}

/**
 * The only place a `.sort()` object gets constructed from client input.
 * `sortBy` is validated against a zod enum before it ever reaches here, and
 * re-checked against `allowedFieldsMap` ({clientKey: mongoFieldPath}) as a
 * second guard — an unrecognized key silently falls back to `defaultSort`
 * rather than ever interpolating raw client input into a Mongo sort spec.
 */
export function buildSortOption(sortBy, sortOrder, allowedFieldsMap, defaultSort) {
  const field = allowedFieldsMap?.[sortBy];
  if (!field) return defaultSort;
  return { [field]: sortOrder === "asc" ? 1 : -1 };
}
