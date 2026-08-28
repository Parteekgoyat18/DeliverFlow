"use client";

import { forwardRef, useId } from "react";
import { cn } from "@/lib/cn";

export const Textarea = forwardRef(function Textarea(
  { label, error, helperText, id, className, rows = 3, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={cn(
          "rounded-md border bg-card px-3 py-2 text-sm text-foreground shadow-xs transition-colors",
          "placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-secondary/25",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error
            ? "border-danger focus:border-danger focus:ring-danger/20"
            : "border-border focus:border-secondary",
          className
        )}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-xs text-danger">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-muted">{helperText}</p>
      ) : null}
    </div>
  );
});
