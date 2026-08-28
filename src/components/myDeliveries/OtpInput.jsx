"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { OTP_LENGTH } from "@/lib/otp";

export function OtpInput({ value, onChange, error, shake, disabled }) {
  return (
    <motion.input
      type="tel"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={OTP_LENGTH}
      value={value}
      disabled={disabled}
      onChange={(event) =>
        onChange(event.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH))
      }
      animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
      aria-label="Delivery OTP"
      aria-invalid={Boolean(error)}
      placeholder={"•".repeat(OTP_LENGTH)}
      className={cn(
        "h-16 w-full rounded-xl border-2 bg-card text-center text-3xl font-semibold tracking-[0.4em] text-foreground shadow-sm",
        "focus:outline-none focus:ring-2 focus:ring-secondary/50",
        "disabled:cursor-not-allowed disabled:opacity-50",
        error ? "border-danger" : "border-border"
      )}
    />
  );
}
