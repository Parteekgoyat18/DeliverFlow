"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Input } from "@/components/ui/Input";
import { ErrorState } from "@/components/ui/ErrorState";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { Pagination } from "@/components/ui/Pagination";
import { BusinessTable } from "@/components/superAdmin/BusinessTable";
import { SuperAdminListSkeleton } from "@/components/superAdmin/SuperAdminListSkeleton";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];

const LIMIT = 20;

export function BusinessesPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let ignore = false;
    api
      .get("/super-admin/businesses", {
        params: { page, limit: LIMIT, search: search || undefined, status },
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
  }, [page, search, status, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const emptyDescription =
    search || status !== "ALL"
      ? "Try adjusting your search or filters."
      : "No businesses have registered on the platform yet.";

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Businesses
        </h1>
        <p className="mt-1 text-sm text-muted">
          View, search, and manage every business on the platform.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-full max-w-xs">
          <Input
            placeholder="Search by name, slug, or email"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search businesses"
          />
        </div>
        <FilterDropdown
          label="Status"
          allLabel="All statuses"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
        />
      </div>

      {state.status === "loading" && <SuperAdminListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load businesses"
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
          <BusinessTable
            businesses={state.data.businesses}
            emptyDescription={emptyDescription}
          />
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </motion.div>
      )}
    </PageContainer>
  );
}
