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
import { SortControl } from "@/components/ui/SortControl";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { CustomerTable } from "@/components/customers/CustomerTable";
import { CustomerListSkeleton } from "@/components/customers/CustomerListSkeleton";
import { CustomerFormModal } from "@/components/customers/CustomerFormModal";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

const SORT_OPTIONS = [
  { value: "name", label: "Name" },
  { value: "createdAt", label: "Date added" },
];

const PARAM_DEFS = {
  search: { default: "" },
  status: { default: "ALL" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortBy: { default: "name" },
  sortOrder: { default: "asc" },
  page: { default: 1, isPage: true },
};

const LIMIT = 20;

export function CustomersPage() {
  const toast = useToast();
  const { values, setValue, page, setPage } = useListQueryState(PARAM_DEFS);
  const [searchInput, setSearchInput] = useState(values.search);
  const [limit, setLimit] = useState(LIMIT);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setValue("search", searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, setValue]);

  useEffect(() => {
    let ignore = false;
    api
      .get("/customers", {
        params: {
          page,
          limit,
          search: values.search || undefined,
          status: values.status,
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
    values.dateFrom,
    values.dateTo,
    values.sortBy,
    values.sortOrder,
    reloadKey,
  ]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function handleSaved(customer, action) {
    setIsFormOpen(false);
    toast.success(action === "created" ? "Customer created." : "Customer updated.");
    retry();
  }

  const hasFilters =
    values.search || values.status !== "ALL" || values.dateFrom || values.dateTo;
  const emptyDescription = hasFilters
    ? "Try adjusting your search or filters."
    : "Add your first customer to get started.";

  return (
    <PageContainer>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
            Customers
          </h1>
          <p className="mt-1 text-sm text-muted">
            View, search, and manage your customers.
          </p>
        </div>
        <Button onClick={() => setIsFormOpen(true)}>Add customer</Button>
      </div>

      <Card className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <SearchInput
              placeholder="Search by name, phone, or email"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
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
          <SortControl
            sortBy={values.sortBy}
            sortOrder={values.sortOrder}
            options={SORT_OPTIONS}
            onSortByChange={(e) => setValue("sortBy", e.target.value)}
            onSortOrderChange={(order) => setValue("sortOrder", order)}
          />
        </div>
      </Card>

      {state.status === "loading" && <CustomerListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load customers"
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
          <CustomerTable
            customers={state.data.customers}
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

      <CustomerFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        customer={null}
        onSaved={handleSaved}
      />
    </PageContainer>
  );
}
