"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { SuperAdminListSkeleton } from "@/components/superAdmin/SuperAdminListSkeleton";
import { formatDateTime } from "@/lib/format";

const STATUS_BADGE_VARIANT = {
  ok: "success",
  connected: "success",
  connecting: "warning",
  disconnecting: "warning",
  disconnected: "danger",
  unknown: "neutral",
};

function StatusCard({ label, status }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-2">
        <Badge variant={STATUS_BADGE_VARIANT[status] ?? "neutral"}>{status}</Badge>
      </div>
    </Card>
  );
}

function formatUptime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function PlatformHealthPage() {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", health: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get("/super-admin/health")
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", health: data.health, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", health: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => {
    setState({ status: "loading", health: null, error: null });
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Platform health
        </h1>
        <p className="mt-1 text-sm text-muted">
          API/database status, basic system statistics, and recent server errors.
        </p>
      </div>

      {state.status === "loading" && <SuperAdminListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load platform health"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "ready" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="space-y-8"
        >
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatusCard label="API" status={state.health.api.status} />
            <StatusCard label="Database" status={state.health.database.status} />
            <Card className="p-4">
              <p className="text-xs font-medium text-muted">
                Uptime
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
                {formatUptime(state.health.system.uptimeSeconds)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-muted">
                Environment
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
                {state.health.system.nodeEnv}
              </p>
            </Card>
          </div>

          <section>
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Recent errors
            </h2>
            {state.health.recentErrors.length === 0 ? (
              <Card className="p-6">
                <EmptyState
                  title="No recent errors"
                  description="Unexpected server errors from the last 30 days will appear here."
                />
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Message</th>
                        <th className="px-4 py-3 font-medium">Route</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Occurred</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {state.health.recentErrors.map((error) => (
                        <tr key={error.id} className="text-foreground">
                          <td className="max-w-md px-4 py-3">{error.message}</td>
                          <td className="px-4 py-3">
                            {error.method && error.path
                              ? `${error.method} ${error.path}`
                              : "—"}
                          </td>
                          <td className="px-4 py-3">{error.statusCode ?? "—"}</td>
                          <td className="px-4 py-3">
                            {formatDateTime(error.occurredAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </section>
        </motion.div>
      )}
    </PageContainer>
  );
}
