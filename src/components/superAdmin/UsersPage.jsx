"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Input } from "@/components/ui/Input";
import { ErrorState } from "@/components/ui/ErrorState";
import { Pagination } from "@/components/ui/Pagination";
import { UserTable } from "@/components/superAdmin/UserTable";
import { SuperAdminListSkeleton } from "@/components/superAdmin/SuperAdminListSkeleton";
import { ROLE_LABELS } from "@/lib/superAdmin";

const ROLE_OPTIONS = [
  { value: "ALL", label: "All roles" },
  { value: "BUSINESS_OWNER", label: ROLE_LABELS.BUSINESS_OWNER },
  { value: "BUSINESS_MANAGER", label: ROLE_LABELS.BUSINESS_MANAGER },
  { value: "DELIVERY_EXECUTIVE", label: ROLE_LABELS.DELIVERY_EXECUTIVE },
  { value: "CUSTOMER", label: ROLE_LABELS.CUSTOMER },
  { value: "SUPER_ADMIN", label: ROLE_LABELS.SUPER_ADMIN },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "All statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "DISABLED", label: "Disabled" },
];

const LIMIT = 20;

export function UsersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("ALL");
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
      .get("/super-admin/users", {
        params: { page, limit: LIMIT, search: search || undefined, role, status },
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
  }, [page, search, role, status, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const emptyDescription =
    search || role !== "ALL" || status !== "ALL"
      ? "Try adjusting your search or filters."
      : "No platform users yet.";

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Platform users
        </h1>
        <p className="mt-1 text-sm text-muted">
          View, search, and disable abusive accounts across every business.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-full max-w-xs">
          <Input
            placeholder="Search by name, email, or phone"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search users"
          />
        </div>
        <select
          className="h-10 rounded-md border border-border bg-card px-3 text-sm text-foreground"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by role"
        >
          {ROLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          className="h-10 rounded-md border border-border bg-card px-3 text-sm text-foreground"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {state.status === "loading" && <SuperAdminListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load users"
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
          <UserTable users={state.data.users} emptyDescription={emptyDescription} />
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </motion.div>
      )}
    </PageContainer>
  );
}
