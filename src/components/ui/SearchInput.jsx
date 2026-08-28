"use client";

import { Input } from "@/components/ui/Input";

/**
 * Thin `Input` wrapper for free-text list search. Debouncing intentionally
 * lives in the calling page (the existing `searchInput` local-state +
 * `setTimeout` pattern every list page already used before this component
 * existed), not here — this only standardizes markup/props.
 */
export function SearchInput({ value, onChange, placeholder, label, className, ...rest }) {
  return (
    <Input
      type="search"
      label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      aria-label={label ?? placeholder}
      className={className}
      {...rest}
    />
  );
}
