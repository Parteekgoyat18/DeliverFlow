"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { useListQueryState } from "@/lib/hooks/useListQueryState";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { DateRangeSelector } from "@/components/ui/DateRangeSelector";
import { NumberRangeSelector } from "@/components/ui/NumberRangeSelector";
import { SortControl } from "@/components/ui/SortControl";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { OrderTable } from "@/components/orders/OrderTable";
import { OrderListSkeleton } from "@/components/orders/OrderListSkeleton";
import { OrderFormModal } from "@/components/orders/OrderFormModal";
import {
  ORDER_STATUS_VALUES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_VALUES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orderStatus";

const STATUS_OPTIONS = ORDER_STATUS_VALUES.map((value) => ({
  value,
  label: ORDER_STATUS_LABELS[value],
}));

const PAYMENT_OPTIONS = PAYMENT_STATUS_VALUES.map((value) => ({
  value,
  label: PAYMENT_STATUS_LABELS[value],
}));

const SORT_OPTIONS = [
  { value: "createdAt", label: "Date created" },
  { value: "totalAmount", label: "Amount" },
  { value: "orderNumber", label: "Order number" },
];

const PARAM_DEFS = {
  search: { default: "" },
  status: { default: "ALL" },
  paymentStatus: { default: "ALL" },
  deliveryStaffId: { default: "" },
  amountMin: { default: "" },
  amountMax: { default: "" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortBy: { default: "createdAt" },
  sortOrder: { default: "desc" },
  page: { default: 1, isPage: true },
};

const LIMIT = 20;

export function OrdersPage() {
  const toast = useToast();
  const { values, setValue, page, setPage } = useListQueryState(PARAM_DEFS);
  const [searchInput, setSearchInput] = useState(values.search);
  const [limit, setLimit] = useState(LIMIT);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [executiveOptions, setExecutiveOptions] = useState([]);

  // Debounce free-text search, committing to the hook (and therefore the
  // URL, and resetting the page) only after the user pauses typing.
  useEffect(() => {
    const timer = setTimeout(() => {
      setValue("search", searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, setValue]);

  // Delivery-executive filter options — fetched once, independent of the
  // list's own filters/pagination.
  useEffect(() => {
    let ignore = false;
    api
      .get("/delivery-staff", { params: { limit: 100, status: "ALL" } })
      .then(({ data }) => {
        if (!ignore) setExecutiveOptions(data.deliveryExecutives);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    api
      .get("/orders", {
        params: {
          page,
          limit,
          search: values.search || undefined,
          status: values.status,
          paymentStatus: values.paymentStatus,
          deliveryStaffId: values.deliveryStaffId || undefined,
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
    values.status,
    values.paymentStatus,
    values.deliveryStaffId,
    values.amountMin,
    values.amountMax,
    values.dateFrom,
    values.dateTo,
    values.sortBy,
    values.sortOrder,
    reloadKey,
  ]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function handleSaved() {
    setIsFormOpen(false);
    toast.success("Order created.");
    retry();
  }

  const hasFilters =
    values.search ||
    values.status !== "ALL" ||
    values.paymentStatus !== "ALL" ||
    values.deliveryStaffId ||
    values.amountMin ||
    values.amountMax ||
    values.dateFrom ||
    values.dateTo;
  const emptyDescription = hasFilters
    ? "Try adjusting your search or filters."
    : "Create your first order to get started.";

  return (
    <PageContainer>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
            Orders
          </h1>
          <p className="mt-1 text-sm text-muted">
            Create and track orders for your business.
          </p>
        </div>
        <Button onClick={() => setIsFormOpen(true)}>Create order</Button>
      </div>

      <Card className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <SearchInput
              placeholder="Search by order number, customer name, or phone"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <FilterDropdown
            label="Status"
            allLabel="All statuses"
            value={values.status}
            onChange={(e) => setValue("status", e.target.value)}
            options={STATUS_OPTIONS}
          />
          <FilterDropdown
            label="Payment status"
            allLabel="All payment statuses"
            value={values.paymentStatus}
            onChange={(e) => setValue("paymentStatus", e.target.value)}
            options={PAYMENT_OPTIONS}
          />
          <FilterDropdown
            label="Delivery executive"
            allLabel="All executives"
            value={values.deliveryStaffId || "ALL"}
            onChange={(e) =>
              setValue("deliveryStaffId", e.target.value === "ALL" ? "" : e.target.value)
            }
            options={executiveOptions.map((exec) => ({ value: exec.id, label: exec.name }))}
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
          title="Couldn't load orders"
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
          <OrderTable orders={state.data.orders} emptyDescription={emptyDescription} />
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

      <OrderFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSaved={handleSaved}
      />
    </PageContainer>
  );
}
