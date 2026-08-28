"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { useListQueryState } from "@/lib/hooks/useListQueryState";
import { PageContainer } from "@/components/layout/PageContainer";
import { Input } from "@/components/ui/Input";
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { DateRangeSelector } from "@/components/ui/DateRangeSelector";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { AuditLogTable } from "@/components/auditLog/AuditLogTable";
import { AuditLogDetailModal } from "@/components/auditLog/AuditLogDetailModal";
import { AuditLogListSkeleton } from "@/components/auditLog/AuditLogListSkeleton";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_VALUES,
  AUDIT_ENTITY_TYPE_LABELS,
  AUDIT_ENTITY_TYPE_VALUES,
} from "@/lib/auditLog";

const ACTION_OPTIONS = AUDIT_ACTION_VALUES.map((value) => ({
  value,
  label: AUDIT_ACTION_LABELS[value],
}));

const ENTITY_OPTIONS = AUDIT_ENTITY_TYPE_VALUES.map((value) => ({
  value,
  label: AUDIT_ENTITY_TYPE_LABELS[value],
}));

const PARAM_DEFS = {
  search: { default: "" },
  action: { default: "ALL" },
  entityType: { default: "ALL" },
  dateFrom: { default: "" },
  dateTo: { default: "" },
  sortOrder: { default: "desc" },
  businessId: { default: "" },
  page: { default: 1, isPage: true },
};

const LIMIT = 25;

/**
 * Shared audit log list — reused by both the Business Owner/Manager view
 * (GET /audit-logs, always scoped to the caller's own tenant server-side)
 * and the Super Admin platform-wide view (GET /super-admin/audit-log, every
 * business by default). `apiPath` and `showBusiness` are the only two
 * things that differ, same parametrization InvoiceTable/InvoiceDetail use
 * for their business/customer split.
 */
export function AuditLogPage({
  apiPath,
  showBusiness = false,
  title = "Audit log",
  description = "Every recorded security and business action, most recent first.",
}) {
  const { values, setValue, page, setPage } = useListQueryState(PARAM_DEFS);
  const [searchInput, setSearchInput] = useState(values.search);
  const [businessIdInput, setBusinessIdInput] = useState(values.businessId);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedEntry, setSelectedEntry] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setValue("search", searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, setValue]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setValue("businessId", businessIdInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [businessIdInput, setValue]);

  useEffect(() => {
    let ignore = false;
    api
      .get(apiPath, {
        params: {
          page,
          limit: LIMIT,
          search: values.search || undefined,
          action: values.action,
          entityType: values.entityType,
          dateFrom: values.dateFrom || undefined,
          dateTo: values.dateTo || undefined,
          sortOrder: values.sortOrder,
          businessId: showBusiness ? values.businessId || undefined : undefined,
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
    apiPath,
    showBusiness,
    page,
    values.search,
    values.action,
    values.entityType,
    values.dateFrom,
    values.dateTo,
    values.sortOrder,
    values.businessId,
    reloadKey,
  ]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const hasFilters =
    values.search ||
    values.action !== "ALL" ||
    values.entityType !== "ALL" ||
    values.dateFrom ||
    values.dateTo ||
    values.businessId;
  const emptyDescription = hasFilters
    ? "Try adjusting your search or filters."
    : "No actions have been recorded yet.";

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs">
          <SearchInput
            label="User"
            placeholder="Search by actor name or entity"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <FilterDropdown
          label="Action"
          allLabel="All actions"
          value={values.action}
          onChange={(e) => setValue("action", e.target.value)}
          options={ACTION_OPTIONS}
        />
        <FilterDropdown
          label="Entity"
          allLabel="All entities"
          value={values.entityType}
          onChange={(e) => setValue("entityType", e.target.value)}
          options={ENTITY_OPTIONS}
        />
        <DateRangeSelector
          dateFrom={values.dateFrom}
          dateTo={values.dateTo}
          onDateFromChange={(e) => setValue("dateFrom", e.target.value)}
          onDateToChange={(e) => setValue("dateTo", e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => setValue("sortOrder", values.sortOrder === "asc" ? "desc" : "asc")}
        >
          {values.sortOrder === "asc" ? "↑ Oldest first" : "↓ Newest first"}
        </Button>
        {showBusiness && (
          <div className="w-full max-w-[220px]">
            <Input
              label="Business ID"
              placeholder="Filter by business"
              value={businessIdInput}
              onChange={(e) => setBusinessIdInput(e.target.value)}
            />
          </div>
        )}
      </div>

      {state.status === "loading" && <AuditLogListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load the audit log"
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
          <AuditLogTable
            entries={state.data.entries}
            emptyDescription={emptyDescription}
            showBusiness={showBusiness}
            onSelect={setSelectedEntry}
          />
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </motion.div>
      )}

      <AuditLogDetailModal
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        showBusiness={showBusiness}
      />
    </PageContainer>
  );
}
