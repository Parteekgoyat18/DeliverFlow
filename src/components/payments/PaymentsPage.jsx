"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { useListQueryState } from "@/lib/hooks/useListQueryState";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { DateRangeSelector } from "@/components/ui/DateRangeSelector";
import { NumberRangeSelector } from "@/components/ui/NumberRangeSelector";
import { SortControl } from "@/components/ui/SortControl";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { PaymentTable } from "@/components/payments/PaymentTable";
import { PaymentsSummary } from "@/components/payments/PaymentsSummary";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";
import { PAYMENT_STATUS_VALUES, PAYMENT_STATUS_LABELS } from "@/lib/orderStatus";
import { PAYMENT_METHOD_LABELS } from "@/lib/paymentMethod";

const METHOD_OPTIONS = Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const STATUS_OPTIONS = PAYMENT_STATUS_VALUES.map((value) => ({
  value,
  label: PAYMENT_STATUS_LABELS[value],
}));

const SORT_OPTIONS = [
  { value: "createdAt", label: "Date created" },
  { value: "amount", label: "Amount" },
  { value: "paidAt", label: "Date paid" },
];

const PARAM_DEFS = {
  search: { default: "" },
  method: { default: "ALL" },
  status: { default: "ALL" },
  amountMin: { default: "" },
  amountMax: { default: "" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortBy: { default: "createdAt" },
  sortOrder: { default: "desc" },
  page: { default: 1, isPage: true },
};

const LIMIT = 20;

export function PaymentsPage() {
  const { values, setValue, page, setPage } = useListQueryState(PARAM_DEFS);
  const [searchInput, setSearchInput] = useState(values.search);
  const [limit, setLimit] = useState(LIMIT);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [summary, setSummary] = useState(null);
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
      .get("/payments", {
        params: {
          page,
          limit,
          search: values.search || undefined,
          method: values.method,
          status: values.status,
          amountMin: values.amountMin || undefined,
          amountMax: values.amountMax || undefined,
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
    values.method,
    values.status,
    values.amountMin,
    values.amountMax,
    values.dateFrom,
    values.dateTo,
    values.sortBy,
    values.sortOrder,
    reloadKey,
  ]);

  // Summary tiles/chart above the table — filter-scoped like the list, but
  // independent of page/limit/sort (an aggregate total across every
  // matching payment, not just the current page), so it doesn't refetch on
  // pagination alone.
  useEffect(() => {
    let ignore = false;
    api
      .get("/payments/summary", {
        params: {
          search: values.search || undefined,
          method: values.method,
          status: values.status,
          amountMin: values.amountMin || undefined,
          amountMax: values.amountMax || undefined,
          dateFrom: values.dateFrom || undefined,
          dateTo: values.dateTo || undefined,
        },
      })
      .then(({ data }) => {
        if (!ignore) setSummary(data.summary);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [
    values.search,
    values.method,
    values.status,
    values.amountMin,
    values.amountMax,
    values.dateFrom,
    values.dateTo,
    reloadKey,
  ]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const hasFilters =
    values.search ||
    values.method !== "ALL" ||
    values.status !== "ALL" ||
    values.amountMin ||
    values.amountMax ||
    values.dateFrom ||
    values.dateTo;
  const emptyDescription = hasFilters
    ? "Try adjusting your filters."
    : "Payments will appear here once orders start collecting money.";

  return (
    <PageContainer>
      <div className="mb-7">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
          Payments
        </h1>
        <p className="mt-1 text-sm text-muted">
          Every COD collection and online payment across your orders.
        </p>
      </div>

      <div className="mb-5">
        <PaymentsSummary summary={summary} />
      </div>

      <Card className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <SearchInput
              placeholder="Search order #, customer, or reference"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <FilterDropdown
            label="Method"
            allLabel="All methods"
            value={values.method}
            onChange={(e) => setValue("method", e.target.value)}
            options={METHOD_OPTIONS}
          />
          <FilterDropdown
            label="Status"
            value={values.status}
            onChange={(e) => setValue("status", e.target.value)}
            options={STATUS_OPTIONS}
          />
          <DateRangeSelector
            dateFrom={values.dateFrom}
            dateTo={values.dateTo}
            onDateFromChange={(e) => setValue("dateFrom", e.target.value)}
            onDateToChange={(e) => setValue("dateTo", e.target.value)}
          />
          <NumberRangeSelector
            min={values.amountMin}
            max={values.amountMax}
            onMinChange={(e) => setValue("amountMin", e.target.value)}
            onMaxChange={(e) => setValue("amountMax", e.target.value)}
          />
          <SortControl
            sortBy={values.sortBy}
            sortOrder={values.sortOrder}
            options={SORT_OPTIONS}
            onSortByChange={(e) => setValue("sortBy", e.target.value)}
            onSortOrderChange={(order) => setValue("sortOrder", order)}
          />
        </div>
      </Card>

      {state.status === "loading" && <OrderListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load payments"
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
          <PaymentTable
            payments={state.data.payments}
            emptyDescription={emptyDescription}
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
