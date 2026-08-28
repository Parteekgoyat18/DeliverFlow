"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loading } from "@/components/ui/Loading";
import { LiveTrackingTable } from "@/components/tracking/LiveTrackingTable";
import { LIVE_TRACKING_POLL_INTERVAL_MS } from "@/lib/tracking";

// Polling, not a push feed — same "no sockets/live-tracking infra yet"
// tradeoff already made for the Delivery Executive dashboard and the
// notification bell. Kept as a plain periodic GET specifically so a later
// WebSocket/SSE upgrade only has to replace this fetch loop; the read side
// (tracking.service.js's listActiveDeliveryLocations) and the response
// shape don't need to change.
export function LiveTrackingPage() {
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get("/tracking/active-deliveries")
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", data, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", data: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    const timer = setInterval(
      () => setReloadKey((k) => k + 1),
      LIVE_TRACKING_POLL_INTERVAL_MS
    );
    return () => clearInterval(timer);
  }, []);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  if (state.status === "loading") {
    return <Loading fullPage label="Loading active deliveries…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load live tracking"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-7">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
          Live Tracking
        </h1>
        <p className="mt-1 text-sm text-muted">
          Active deliveries and each executive&apos;s last known location. This is the
          most recently reported position, not a live feed.
        </p>
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
        <LiveTrackingTable deliveries={state.data.deliveries} />
      </motion.div>
    </PageContainer>
  );
}
