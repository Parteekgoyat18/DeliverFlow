"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { useListQueryState } from "@/lib/hooks/useListQueryState";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loading } from "@/components/ui/Loading";
import { Pagination } from "@/components/ui/Pagination";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { DateRangeSelector } from "@/components/ui/DateRangeSelector";
import {
  NOTIFICATION_TYPE_LABELS,
  NOTIFICATION_TYPE_BADGE_VARIANTS,
} from "@/lib/notificationType";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

const TYPE_OPTIONS = Object.entries(NOTIFICATION_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const PARAM_DEFS = {
  type: { default: "ALL" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortOrder: { default: "desc" },
  page: { default: 1, isPage: true },
};

const LIMIT = 20;

function orderLinkFor(role, relatedOrderId) {
  if (!relatedOrderId) return null;
  if (role === "BUSINESS_OWNER" || role === "BUSINESS_MANAGER") {
    return `/orders/${relatedOrderId}`;
  }
  if (role === "DELIVERY_EXECUTIVE") return `/my-deliveries/${relatedOrderId}`;
  return null;
}

function NotificationRow({ notification, href, onMarkRead }) {
  const body = (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-foreground">
          {notification.title}
        </p>
        <Badge variant={NOTIFICATION_TYPE_BADGE_VARIANTS[notification.type] ?? "neutral"}>
          {NOTIFICATION_TYPE_LABELS[notification.type] ?? notification.type}
        </Badge>
        {!notification.isRead && <Badge variant="info">New</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {notification.message}
      </p>
      <p className="mt-1 text-xs text-muted">
        {formatDateTime(notification.createdAt)}
      </p>
    </div>
  );

  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 px-4 py-4",
        !notification.isRead && "bg-info-bg"
      )}
    >
      {href ? (
        <Link href={href} onClick={onMarkRead} className="min-w-0 flex-1">
          {body}
        </Link>
      ) : (
        body
      )}
      {!notification.isRead && (
        <Button variant="ghost" size="sm" onClick={onMarkRead}>
          Mark read
        </Button>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const { user } = useAuth();
  const { values, setValue, page, setPage } = useListQueryState(PARAM_DEFS);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get("/notifications", {
        params: {
          page,
          limit: LIMIT,
          unreadOnly,
          type: values.type,
          dateFrom: values.dateFrom || undefined,
          dateTo: values.dateTo || undefined,
          sortOrder: values.sortOrder,
        },
      })
      .then(({ data, meta }) => {
        if (!ignore) {
          setState({
            status: "ready",
            data: { ...data, pagination: meta.pagination },
            error: null,
          });
        }
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", data: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [page, unreadOnly, values.type, values.dateFrom, values.dateTo, values.sortOrder, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const markRead = useCallback((id) => {
    setState((prev) => {
      if (!prev.data) return prev;
      return {
        ...prev,
        data: {
          ...prev.data,
          notifications: prev.data.notifications.map((n) =>
            n.id === id ? { ...n, isRead: true } : n
          ),
          unreadCount: Math.max(0, prev.data.unreadCount - 1),
        },
      };
    });
    api.patch(`/notifications/${id}/read`).catch(() => setReloadKey((k) => k + 1));
  }, []);

  const markAllRead = useCallback(() => {
    setState((prev) => {
      if (!prev.data) return prev;
      return {
        ...prev,
        data: {
          ...prev.data,
          notifications: prev.data.notifications.map((n) => ({ ...n, isRead: true })),
          unreadCount: 0,
        },
      };
    });
    api.post("/notifications/mark-all-read").catch(() => setReloadKey((k) => k + 1));
  }, []);

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-muted">
            Updates on orders, deliveries, and payments.
          </p>
        </div>
        {state.status === "ready" && state.data.unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            Mark all as read
          </Button>
        )}
      </div>

      <div className="mb-4 flex gap-2">
        <Button
          variant={unreadOnly ? "outline" : "secondary"}
          size="sm"
          onClick={() => {
            setUnreadOnly(false);
            setPage(1);
          }}
        >
          All
        </Button>
        <Button
          variant={unreadOnly ? "secondary" : "outline"}
          size="sm"
          onClick={() => {
            setUnreadOnly(true);
            setPage(1);
          }}
        >
          Unread
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <FilterDropdown
          label="Type"
          allLabel="All types"
          value={values.type}
          onChange={(e) => setValue("type", e.target.value)}
          options={TYPE_OPTIONS}
        />
        <DateRangeSelector
          dateFrom={values.dateFrom}
          dateTo={values.dateTo}
          onDateFromChange={(e) => setValue("dateFrom", e.target.value)}
          onDateToChange={(e) => setValue("dateTo", e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => setValue("sortOrder", values.sortOrder === "asc" ? "desc" : "asc")}
        >
          {values.sortOrder === "asc" ? "↑ Oldest first" : "↓ Newest first"}
        </Button>
      </div>

      {state.status === "loading" && <Loading label="Loading notifications…" />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load notifications"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "ready" && state.data.notifications.length === 0 && (
        <Card className="p-6">
          <EmptyState
            title={unreadOnly ? "No unread notifications" : "No notifications yet"}
            description="Updates about your orders and deliveries will show up here."
          />
        </Card>
      )}

      {state.status === "ready" && state.data.notifications.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <Card className="divide-y divide-border/70">
            {state.data.notifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                href={orderLinkFor(user?.role, notification.relatedOrderId)}
                onMarkRead={() => markRead(notification.id)}
              />
            ))}
          </Card>
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </motion.div>
      )}
    </PageContainer>
  );
}
