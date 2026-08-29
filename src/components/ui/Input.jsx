"use client";

import { forwardRef, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { EyeIcon, EyeOffIcon } from "@/components/layout/icons";

export const Input = forwardRef(function Input(
  { label, error, helperText, id, className, type, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const isPassword = type === "password";
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={isPassword && revealed ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={cn(
            "h-10 w-full rounded-md border bg-card px-3 text-sm text-foreground shadow-xs transition-colors",
            "placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-secondary/25",
            "disabled:cursor-not-allowed disabled:opacity-50",
            isPassword && "pr-10",
            error
              ? "border-danger focus:border-danger focus:ring-danger/20"
              : "border-border focus:border-secondary",
            className
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted hover:text-foreground"
          >
            {revealed ? (
              <EyeOffIcon className="h-4.5 w-4.5" />
            ) : (
              <EyeIcon className="h-4.5 w-4.5" />
            )}
          </button>
        )}
      </div>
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
