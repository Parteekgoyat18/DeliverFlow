"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { useListQueryState } from "@/lib/hooks/useListQueryState";
import { PageContainer } from "@/components/layout/PageContainer";
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { DateRangeSelector } from "@/components/ui/DateRangeSelector";
import { SortControl } from "@/components/ui/SortControl";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { InvoiceTable } from "@/components/invoices/InvoiceTable";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";
import { INVOICE_STATUS_VALUES, INVOICE_STATUS_LABELS } from "@/lib/invoiceStatus";
import { PAYMENT_STATUS_VALUES, PAYMENT_STATUS_LABELS } from "@/lib/orderStatus";

const STATUS_OPTIONS = INVOICE_STATUS_VALUES.map((value) => ({
  value,
  label: INVOICE_STATUS_LABELS[value],
}));

const PAYMENT_STATUS_OPTIONS = PAYMENT_STATUS_VALUES.map((value) => ({
  value,
  label: PAYMENT_STATUS_LABELS[value],
}));

const SORT_OPTIONS = [
  { value: "createdAt", label: "Date created" },
  { value: "totalAmount", label: "Amount" },
  { value: "issuedAt", label: "Date issued" },
  { value: "invoiceNumber", label: "Invoice number" },
];

const PARAM_DEFS = {
  search: { default: "" },
  status: { default: "ALL" },
  paymentStatus: { default: "ALL" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortBy: { default: "createdAt" },
  sortOrder: { default: "desc" },
  page: { default: 1, isPage: true },
};

const LIMIT = 20;

export function InvoicesPage() {
  const { values, setValue, page, setPage } = useListQueryState(PARAM_DEFS);
  const [searchInput, setSearchInput] = useState(values.search);
  const [limit, setLimit] = useState(LIMIT);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setValue("search", searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, setValue]);

  useEffect(() => {
    let ignore = false;
    api
      .get("/invoices", {
        params: {
          page,
          limit,
          search: values.search || undefined,
          status: values.status,
          paymentStatus: values.paymentStatus,
          dateFrom: values.dateFrom || undefined,
          dateTo: values.dateTo || undefined,
          sortBy: values.sortBy,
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
  }, [
    page,
    limit,
    values.search,
    values.status,
    values.paymentStatus,
    values.dateFrom,
    values.dateTo,
    values.sortBy,
    values.sortOrder,
    reloadKey,
  ]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const hasFilters =
    values.search ||
    values.status !== "ALL" ||
    values.paymentStatus !== "ALL" ||
    values.dateFrom ||
    values.dateTo;
  const emptyDescription = hasFilters
    ? "Try adjusting your search or filters."
    : "Invoices are generated automatically once an order is delivered.";

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Invoices
        </h1>
        <p className="mt-1 text-sm text-muted">
          Every invoice generated for a completed order.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs">
          <SearchInput
            placeholder="Search invoice #, order #, customer…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <FilterDropdown
          label="Invoice status"
          allLabel="All invoice statuses"
          value={values.status}
          onChange={(e) => setValue("status", e.target.value)}
          options={STATUS_OPTIONS}
        />
        <FilterDropdown
          label="Payment status"
          allLabel="All payment statuses"
          value={values.paymentStatus}
          onChange={(e) => setValue("paymentStatus", e.target.value)}
          options={PAYMENT_STATUS_OPTIONS}
        />
        <DateRangeSelector
          dateFrom={values.dateFrom}
          dateTo={values.dateTo}
          onDateFromChange={(e) => setValue("dateFrom", e.target.value)}
          onDateToChange={(e) => setValue("dateTo", e.target.value)}
        />
        <SortControl
          sortBy={values.sortBy}
          sortOrder={values.sortOrder}
          options={SORT_OPTIONS}
          onSortByChange={(e) => setValue("sortBy", e.target.value)}
          onSortOrderChange={(order) => setValue("sortOrder", order)}
        />
      </div>

      {state.status === "loading" && <OrderListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load invoices"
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
            detailHrefBase="/invoices"
          />
          <Pagination
            pagination={state.data.pagination}
            onPageChange={setPage}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
          />
        </motion.div>
      )}
    </PageContainer>
  );
}
