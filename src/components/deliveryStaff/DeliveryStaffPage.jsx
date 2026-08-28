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
import { DeliveryStaffList } from "@/components/deliveryStaff/DeliveryStaffList";
import { DeliveryStaffListSkeleton } from "@/components/deliveryStaff/DeliveryStaffListSkeleton";
import { DeliveryStaffFormModal } from "@/components/deliveryStaff/DeliveryStaffFormModal";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "SUSPENDED", label: "Suspended" },
];

const AVAILABILITY_OPTIONS = [
  { value: "ONLINE", label: "Online" },
  { value: "OFFLINE", label: "Offline" },
  { value: "BUSY", label: "Busy" },
];

const SORT_OPTIONS = [
  { value: "createdAt", label: "Date added" },
  { value: "joinedAt", label: "Joined date" },
  { value: "employeeCode", label: "Employee ID" },
  { value: "completionRate", label: "Delivery performance" },
  { value: "totalDeliveries", label: "Total deliveries" },
];

const PARAM_DEFS = {
  search: { default: "" },
  status: { default: "ALL" },
  availability: { default: "ALL" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortBy: { default: "createdAt" },
  sortOrder: { default: "desc" },
  page: { default: 1, isPage: true },
};

const LIMIT = 20;

export function DeliveryStaffPage() {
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
      .get("/delivery-staff", {
        params: {
          page,
          limit,
          search: values.search || undefined,
          status: values.status,
          availability: values.availability,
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
    values.availability,
    values.dateFrom,
    values.dateTo,
    values.sortBy,
    values.sortOrder,
    reloadKey,
  ]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function handleSaved(staff, action) {
    setIsFormOpen(false);
    toast.success(
      action === "created" ? "Delivery executive added." : "Delivery executive updated."
    );
    retry();
  }

  const hasFilters =
    values.search ||
    values.status !== "ALL" ||
    values.availability !== "ALL" ||
    values.dateFrom ||
    values.dateTo;
  const emptyDescription = hasFilters
    ? "Try adjusting your search or filters."
    : "Add your first delivery executive to get started.";

  return (
    <PageContainer>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
            Delivery Boys
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage your delivery executives and their availability.
          </p>
        </div>
        <Button onClick={() => setIsFormOpen(true)}>Add delivery executive</Button>
      </div>

      <Card className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <SearchInput
              placeholder="Search by name, phone, email, or ID"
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
          <FilterDropdown
            label="Availability"
            allLabel="All availability"
            value={values.availability}
            onChange={(e) => setValue("availability", e.target.value)}
            options={AVAILABILITY_OPTIONS}
          />
          <DateRangeSelector
            dateFrom={values.dateFrom}
            dateTo={values.dateTo}
            fromLabel="Joined from"
            toLabel="Joined to"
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

      {state.status === "loading" && <DeliveryStaffListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load delivery staff"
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
          <DeliveryStaffList
            deliveryExecutives={state.data.deliveryExecutives}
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

      <DeliveryStaffFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        staff={null}
        onSaved={handleSaved}
      />
    </PageContainer>
  );
}
