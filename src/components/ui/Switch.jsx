"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

/**
 * Labeled boolean toggle — Business Settings' delivery-requirement and
 * staff-permission flags are the first feature in this codebase with more
 * than a couple of boolean fields, so a dedicated control earns its keep
 * here (mirrors Input/Textarea's label+helperText shape rather than a bare
 * checkbox).
 */
export function Switch({ label, description, checked, onChange, disabled, id }) {
  const generatedId = useId();
  const switchId = id || generatedId;

  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="flex flex-col gap-0.5">
        <label
          htmlFor={switchId}
          className={cn("text-sm font-medium text-foreground", disabled && "opacity-50")}
        >
          {label}
        </label>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      <button
        type="button"
        id={switchId}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-primary" : "bg-border"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-5"
          )}
        />
      </button>
    </div>
  );
}
