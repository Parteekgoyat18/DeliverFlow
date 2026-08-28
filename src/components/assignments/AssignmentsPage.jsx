"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { ErrorState } from "@/components/ui/ErrorState";
import { Loading } from "@/components/ui/Loading";
import { UnassignedOrdersTable } from "@/components/assignments/UnassignedOrdersTable";
import { AvailableExecutivesPanel } from "@/components/assignments/AvailableExecutivesPanel";
import { AssignmentModal } from "@/components/assignments/AssignmentModal";
import { useToast } from "@/context/ToastContext";

const LIMIT = 50;

export function AssignmentsPage() {
  const [ordersState, setOrdersState] = useState({
    status: "loading",
    orders: null,
    error: null,
  });
  const [execsState, setExecsState] = useState({
    status: "loading",
    executives: null,
    error: null,
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [assigningOrder, setAssigningOrder] = useState(null);
  const toast = useToast();

  useEffect(() => {
    let ignore = false;
    api
      .get("/orders", { params: { status: "PENDING", limit: LIMIT, page: 1 } })
      .then(({ data }) => {
        if (!ignore)
          setOrdersState({ status: "ready", orders: data.orders, error: null });
      })
      .catch((error) => {
        if (!ignore) setOrdersState({ status: "error", orders: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let ignore = false;
    api
      .get("/delivery-staff/available")
      .then(({ data }) => {
        if (!ignore) {
          setExecsState({
            status: "ready",
            executives: data.deliveryExecutives,
            error: null,
          });
        }
      })
      .catch((error) => {
        if (!ignore) setExecsState({ status: "error", executives: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function handleAssigned(order) {
    setAssigningOrder(null);
    toast.success(
      `${order.orderNumber} assigned to ${order.deliveryStaff?.name ?? "a delivery executive"}.`
    );
    retry();
  }

  const isLoading = ordersState.status === "loading" || execsState.status === "loading";
  const hasError = ordersState.status === "error" || execsState.status === "error";

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Assignments
        </h1>
        <p className="mt-1 text-sm text-muted">
          Assign pending orders to an eligible delivery executive.
        </p>
      </div>

      {isLoading && <Loading label="Loading assignments…" />}

      {hasError && (
        <ErrorState
          title="Couldn't load assignments"
          description={
            ordersState.error?.message ?? execsState.error?.message ?? "Please try again."
          }
          onRetry={retry}
        />
      )}

      {!isLoading && !hasError && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="grid gap-6 lg:grid-cols-3"
        >
          <section className="lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Unassigned orders
            </h2>
            <UnassignedOrdersTable
              orders={ordersState.orders}
              onAssign={(order) => setAssigningOrder(order)}
            />
          </section>

          <section className="lg:col-span-1">
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Available delivery executives
            </h2>
            <AvailableExecutivesPanel executives={execsState.executives} />
          </section>
        </motion.div>
      )}

      <AssignmentModal
        isOpen={Boolean(assigningOrder)}
        onClose={() => setAssigningOrder(null)}
        order={
          assigningOrder
            ? { id: assigningOrder.id, orderNumber: assigningOrder.orderNumber }
            : null
        }
        onAssigned={handleAssigned}
      />
    </PageContainer>
  );
}
