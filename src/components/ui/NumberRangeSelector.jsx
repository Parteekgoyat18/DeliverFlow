"use client";

import { Input } from "@/components/ui/Input";

/** Paired "min"/"max" numeric inputs — used for amount-range filters (Orders, Payments). */
export function NumberRangeSelector({
  min,
  max,
  onMinChange,
  onMaxChange,
  minLabel = "Min amount",
  maxLabel = "Max amount",
}) {
  return (
    <>
      <Input
        type="number"
        inputMode="decimal"
        min="0"
        label={minLabel}
        value={min}
        onChange={onMinChange}
        aria-label={minLabel}
        className="w-28"
      />
      <Input
        type="number"
        inputMode="decimal"
        min="0"
        label={maxLabel}
        value={max}
        onChange={onMaxChange}
        aria-label={maxLabel}
        className="w-28"
      />
    </>
  );
}
