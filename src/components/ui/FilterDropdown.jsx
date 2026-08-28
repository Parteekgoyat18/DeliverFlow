"use client";

import { Select } from "@/components/ui/Select";

/**
 * `Select` wrapper for a list page's "filter by enum" dropdowns
 * (status/availability/method/action/…) — auto-renders the "All ..." option
 * every list page previously hand-built as the first entry of its own local
 * options array.
 */
export function FilterDropdown({
  label,
  value,
  onChange,
  options,
  includeAll = true,
  allLabel = "All",
  className,
  ...rest
}) {
  return (
    <Select
      label={label}
      value={value}
      onChange={onChange}
      aria-label={label}
      className={className}
      {...rest}
    >
      {includeAll && <option value="ALL">{allLabel}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}
