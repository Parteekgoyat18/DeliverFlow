"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

// Not a live-push feed (no sockets yet — that's Phase 5), same polling
// approach and interval already used by the Delivery Executive dashboard.
const POLL_INTERVAL_MS = 20000;
const PREVIEW_LIMIT = 5;

function orderLinkFor(role, relatedOrderId) {
  if (!relatedOrderId) return null;
  if (role === "BUSINESS_OWNER" || role === "BUSINESS_MANAGER") {
    return `/orders/${relatedOrderId}`;
  }
  if (role === "DELIVERY_EXECUTIVE") return `/my-deliveries/${relatedOrderId}`;
  // Customers have no order-detail page in this app yet — render without a link.
  return null;
}

function BellIcon() {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
      />
    </svg>
  );
}

export function NotificationBell() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preview, setPreview] = useState({ status: "idle", notifications: [] });
  const containerRef = useRef(null);

  useEffect(() => {
    let ignore = false;
    function poll() {
      api
        .get("/notifications/unread-count")
        .then(({ data }) => {
          if (!ignore) setUnreadCount(data.count);
        })
        .catch(() => {});
    }
    poll();
    const timer = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      ignore = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let ignore = false;
    api
      .get("/notifications", { params: { limit: PREVIEW_LIMIT } })
      .then(({ data }) => {
        if (!ignore) setPreview({ status: "ready", notifications: data.notifications });
      })
      .catch(() => {
        if (!ignore) setPreview({ status: "error", notifications: [] });
      });
    return () => {
      ignore = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Escape-to-close, mirroring Modal.jsx's own keydown-listener-while-open
  // pattern.
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const markRead = useCallback((id) => {
    setPreview((state) => ({
      ...state,
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, isRead: true } : n
      ),
    }));
    setUnreadCount((count) => Math.max(0, count - 1));
    api.patch(`/notifications/${id}/read`).catch(() => {});
  }, []);

  const markAllRead = useCallback(() => {
    setPreview((state) => ({
      ...state,
      notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
    }));
    setUnreadCount(0);
    api.post("/notifications/mark-all-read").catch(() => {});
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label="Notifications"
        aria-haspopup="true"
        aria-expanded={isOpen}
        className="relative rounded-md p-1.5 text-muted transition-colors duration-150 hover:bg-accent/60 hover:text-primary"
      >
        <BellIcon />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key={unreadCount > 99 ? "99+" : unreadCount}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-medium text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute right-0 z-40 mt-2 w-80 origin-top-right rounded-lg border border-border bg-card shadow-md"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="text-sm font-semibold text-foreground">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-medium text-muted hover:text-foreground"
                >
                  Mark all as read
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {preview.status === "ready" && preview.notifications.length === 0 && (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  You&apos;re all caught up.
                </p>
              )}
              {preview.notifications.map((notification) => {
                const href = orderLinkFor(user?.role, notification.relatedOrderId);
                const handleClick = () => {
                  if (!notification.isRead) markRead(notification.id);
                  setIsOpen(false);
                };
                const itemClassName = cn(
                  "block w-full border-b border-border/70 px-4 py-3 text-left text-sm last:border-0",
                  !notification.isRead && "bg-accent/60"
                );
                const body = (
                  <>
                    <p className="font-medium text-foreground">{notification.title}</p>
                    <p className="mt-0.5 text-muted">{notification.message}</p>
                    <p className="mt-1 text-xs text-muted/70">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </>
                );
                return href ? (
                  <Link
                    key={notification.id}
                    href={href}
                    onClick={handleClick}
                    className={itemClassName}
                  >
                    {body}
                  </Link>
                ) : (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={handleClick}
                    className={itemClassName}
                  >
                    {body}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-border px-4 py-2">
              <Link
                href="/notifications"
                onClick={() => setIsOpen(false)}
                className="block text-center text-xs font-medium text-muted hover:text-foreground"
              >
                View all
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
