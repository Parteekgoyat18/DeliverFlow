"use client";

import { forwardRef, useId } from "react";
import { cn } from "@/lib/cn";

/**
 * Labeled <select> mirroring Input's label/error/helperText shape — prior
 * forms (register page, CustomersPage's status filter) inlined a bare
 * <select>; Business Settings has enough of them (business type, several
 * enum-backed dropdowns) to warrant the shared component other forms can
 * adopt later.
 */
export const Select = forwardRef(function Select(
  { label, error, helperText, id, className, children, ...props },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${selectId}-error` : undefined}
        className={cn(
          "h-10 rounded-md border bg-card px-3 text-sm text-foreground shadow-xs transition-colors",
          "focus:outline-none focus:ring-2 focus:ring-secondary/25",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error
            ? "border-danger focus:border-danger focus:ring-danger/20"
            : "border-border focus:border-secondary",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={`${selectId}-error`} className="text-xs text-danger">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-muted">{helperText}</p>
      ) : null}
    </div>
  );
});
