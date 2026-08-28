"use client";

import { Input } from "@/components/ui/Input";

/** Paired "from"/"to" date inputs — replaces the repeated pair every list page hand-built. */
export function DateRangeSelector({
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  fromLabel = "From",
  toLabel = "To",
}) {
  return (
    <>
      <Input
        type="date"
        label={fromLabel}
        value={dateFrom}
        onChange={onDateFromChange}
        aria-label={fromLabel}
        className="w-auto"
      />
      <Input
        type="date"
        label={toLabel}
        value={dateTo}
        onChange={onDateToChange}
        aria-label={toLabel}
        className="w-auto"
      />
    </>
  );
}
