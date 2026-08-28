"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/cn";

const STEPS = [
  { key: "ASSIGNED", label: "Assigned" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "ARRIVED", label: "Arrived" },
  { key: "OTP_VERIFIED", label: "Verified" },
  { key: "DELIVERED", label: "Delivered" },
];

/**
 * Compact horizontal stepper for the executive's own execution flow — only
 * meaningful for the 5 forward statuses above (ASSIGNED..DELIVERED); the
 * caller is expected to render CANCELLED/DELIVERY_ATTEMPTED as a separate
 * banner instead of this stepper.
 */
export function DeliveryProgressSteps({ status }) {
  const currentIndex = STEPS.findIndex((step) => step.key === status);

  return (
    <div className="flex items-start">
      {STEPS.map((step, index) => {
        const isDone = currentIndex > index;
        const isActive = index === currentIndex;
        const reached = currentIndex >= index;

        return (
          <div key={step.key} className="flex flex-1 items-start last:flex-none">
            {index > 0 && (
              <div
                className={cn(
                  "mt-3.5 h-0.5 flex-1 transition-colors",
                  reached ? "bg-primary" : "bg-border"
                )}
              />
            )}
            <div className="flex w-14 flex-col items-center">
              <motion.div
                initial={false}
                animate={{ scale: isActive ? 1.15 : 1 }}
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  isDone
                    ? "bg-primary text-primary-foreground"
                    : isActive
                      ? "border-2 border-primary text-primary"
                      : "border-2 border-border text-muted"
                )}
              >
                {isDone ? "✓" : index + 1}
              </motion.div>
              <span
                className={cn(
                  "mt-1.5 text-center text-[10px] leading-tight font-medium",
                  isActive || isDone
                    ? "text-foreground"
                    : "text-muted"
                )}
              >
                {step.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
