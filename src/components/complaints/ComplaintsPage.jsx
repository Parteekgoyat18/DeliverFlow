"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { FilterDropdown } from "@/components/ui/FilterDropdown";
import { Pagination } from "@/components/ui/Pagination";
import { ComplaintTable } from "@/components/complaints/ComplaintTable";
import { ComplaintListSkeleton } from "@/components/complaints/ComplaintListSkeleton";
import { ComplaintFormModal } from "@/components/complaints/ComplaintFormModal";
import { COMPLAINT_STATUS_LABELS } from "@/lib/complaint";

const STATUS_OPTIONS = Object.entries(COMPLAINT_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const LIMIT = 20;

export function ComplaintsPage() {
  const toast = useToast();
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get("/complaints", { params: { page, limit: LIMIT, status } })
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

  function handleSaved() {
    setIsFormOpen(false);
    toast.success("Complaint logged. AI analysis runs automatically.");
    setPage(1);
    retry();
  }

  const emptyDescription =
    status !== "ALL"
      ? "Try a different status filter."
      : "Log your first complaint to get started.";

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Complaints
          </h1>
          <p className="mt-1 text-sm text-muted">
            Customer complaints, automatically triaged by AI.
          </p>
        </div>
        <Button onClick={() => setIsFormOpen(true)}>Log complaint</Button>
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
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

      {state.status === "loading" && <ComplaintListSkeleton />}

      {state.status === "error" && (
        <ErrorState
          title="Couldn't load complaints"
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
          <ComplaintTable
            complaints={state.data.complaints}
            emptyDescription={emptyDescription}
          />
          <Pagination pagination={state.data.pagination} onPageChange={setPage} />
        </motion.div>
      )}

      <ComplaintFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSaved={handleSaved}
      />
    </PageContainer>
  );
}
