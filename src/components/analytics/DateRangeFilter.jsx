"use client";

import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ANALYTICS_RANGE_LABELS, ANALYTICS_RANGE_VALUES } from "@/lib/analyticsRange";

/**
 * One filter row, above every chart it scopes (dataviz skill: date range
 * first, presets before custom) — every chart/stat on the page re-renders
 * against the same range so the numbers always agree.
 */
export function DateRangeFilter({
  range,
  onRangeChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
}) {
  return (
    <Card className="mb-5 flex flex-wrap items-center gap-2 p-4 sm:p-5">
      {ANALYTICS_RANGE_VALUES.map((value) => (
        <Button
          key={value}
          type="button"
          size="sm"
          variant={range === value ? "primary" : "outline"}
          onClick={() => onRangeChange(value)}
        >
          {ANALYTICS_RANGE_LABELS[value]}
        </Button>
      ))}

      {range === "CUSTOM" && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={customFrom}
            onChange={(event) => onCustomFromChange(event.target.value)}
            aria-label="From date"
            className="w-auto"
          />
          <span className="text-sm text-muted">to</span>
          <Input
            type="date"
            value={customTo}
            onChange={(event) => onCustomToChange(event.target.value)}
            aria-label="To date"
            className="w-auto"
          />
        </div>
      )}
    </Card>
  );
}
