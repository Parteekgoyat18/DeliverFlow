"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { CheckCircleIcon, AlertCircleIcon, InfoCircleIcon, CloseIcon } from "@/components/layout/icons";

const VARIANT_STYLES = {
  success: {
    className: "border-success/20 bg-success-bg text-success",
    Icon: CheckCircleIcon,
  },
  error: {
    className: "border-danger/20 bg-danger-bg text-danger",
    Icon: AlertCircleIcon,
  },
  info: {
    className: "border-info/20 bg-info-bg text-info",
    Icon: InfoCircleIcon,
  },
};

function ToastCard({ variant, message, onDismiss }) {
  const { className, Icon } = VARIANT_STYLES[variant] ?? VARIANT_STYLES.info;

  return (
    <motion.div
      layout
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: -8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={cn(
        "pointer-events-auto flex w-full items-start gap-2.5 rounded-lg border px-4 py-3 text-sm shadow-md sm:w-96",
        className
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="shrink-0 rounded-md p-0.5 opacity-60 transition-opacity duration-150 hover:opacity-100"
      >
        <CloseIcon className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}

// Portals into document.body must not render on the server (no `document`
// there) or during the client's first hydration pass (which must match the
// server's output exactly) — only once mounted is it safe to add this DOM
// node that never existed in the SSR markup. useSyncExternalStore's
// server/client snapshot split is the React-blessed way to express that
// without a setState-in-effect (forbidden by this project's ESLint config,
// see PROGRESS.md): getServerSnapshot (false) is used for both the server
// render and the client's first hydration pass, then React re-invokes
// getSnapshot (true) right after — no subscription ever actually fires.
const noopSubscribe = () => () => {};

export function ToastViewport({ toasts, onDismiss }) {
  const isMounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  if (!isMounted) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-4 top-4 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4">
      <AnimatePresence>
        {toasts.map((toast) => (
          <ToastCard
            key={toast.id}
            variant={toast.variant}
            message={toast.message}
            onDismiss={() => onDismiss(toast.id)}
          />
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
}
