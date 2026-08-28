"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { ErrorState } from "@/components/ui/ErrorState";
import { Card } from "@/components/ui/Card";
import { SuperAdminListSkeleton } from "@/components/superAdmin/SuperAdminListSkeleton";
import { PlatformMetricsGrid } from "@/components/superAdmin/PlatformMetricsGrid";

const QUICK_LINKS = [
  {
    href: "/super-admin/businesses",
    title: "Businesses",
    description: "View, search, activate, and suspend tenant businesses.",
  },
  {
    href: "/super-admin/users",
    title: "Platform users",
    description: "View, search, and disable abusive accounts.",
  },
  {
    href: "/super-admin/health",
    title: "Platform health",
    description: "API/database status, system stats, and recent errors.",
  },
];

export function SuperAdminDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ status: "loading", dashboard: null, error: null });

  useEffect(() => {
    let ignore = false;
    api
      .get("/super-admin/dashboard")
      .then(({ data }) => {
        if (!ignore)
          setState({ status: "ready", dashboard: data.dashboard, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", dashboard: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => {
    setState({ status: "loading", dashboard: null, error: null });
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Platform dashboard
        </h1>
        <p className="mt-1 text-sm text-muted">
          DeliverFlow platform-wide totals across every business.
        </p>
      </div>

      {state.status === "loading" && <SuperAdminListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load the platform dashboard"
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
          <div>
            <PlatformMetricsGrid dashboard={state.dashboard} />
            <p className="mt-2 text-xs text-muted">
              Platform revenue is the total of every business&apos;s own collected
              payments, not a DeliverFlow subscription fee — this app has no billing model
              for tenant businesses.
            </p>
          </div>

          <section>
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Manage
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {QUICK_LINKS.map((link) => (
                <Link key={link.href} href={link.href}>
                  <Card className="h-full p-5 transition-colors hover:border-secondary/40">
                    <h3 className="text-sm font-semibold text-foreground">
                      {link.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted">
                      {link.description}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        </motion.div>
      )}
    </PageContainer>
  );
}
