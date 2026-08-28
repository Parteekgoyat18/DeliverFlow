"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { ErrorState } from "@/components/ui/ErrorState";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { Pagination } from "@/components/ui/Pagination";
import { InvoiceTable } from "@/components/invoices/InvoiceTable";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";
import { INVOICE_STATUS_VALUES, INVOICE_STATUS_LABELS } from "@/lib/invoiceStatus";

const STATUS_OPTIONS = INVOICE_STATUS_VALUES.map((value) => ({
  value,
  label: INVOICE_STATUS_LABELS[value],
}));

const LIMIT = 20;

export function MyInvoicesPage() {
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get("/customers/me/invoices", { params: { page, limit: LIMIT, status } })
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
  }, [page, status, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const emptyDescription =
    status !== "ALL"
      ? "Try a different status filter."
      : "Your invoices will appear here once an order is delivered.";

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          My Invoices
        </h1>
        <p className="mt-1 text-sm text-muted">
          Invoices for your completed orders.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <FilterDropdown
          label="Invoice status"
          allLabel="All invoice statuses"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
        />
      </div>

      {state.status === "loading" && <OrderListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load your invoices"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      )}

      {state.status === "ready" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <InvoiceTable
            invoices={state.data.invoices}
            emptyDescription={emptyDescription}
            detailHrefBase="/my-invoices"
            showCustomer={false}
          />
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </motion.div>
      )}
    </PageContainer>
  );
}
