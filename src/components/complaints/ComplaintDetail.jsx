"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { ComplaintStatusBadge } from "@/components/complaints/ComplaintStatusBadge";
import { AiAnalysisCard } from "@/components/complaints/AiAnalysisCard";
import { COMPLAINT_STATUS_LABELS } from "@/lib/complaint";
import { formatDateTime } from "@/lib/format";

// Same "poll until an async job finishes" interval + cleanup pattern as
// DeliveryExecutiveDashboard/NotificationBell — AI analysis runs in the
// background after a complaint is created/retried, so PENDING needs to
// flip to COMPLETED/FAILED without a manual reload.
const AI_ANALYSIS_POLL_INTERVAL_MS = 20000;

export function ComplaintDetail({ complaintId }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ status: "loading", complaint: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [statusDraft, setStatusDraft] = useState(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isRetryingAi, setIsRetryingAi] = useState(false);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/complaints/${complaintId}`)
      .then(({ data }) => {
        if (!ignore) {
          setState({ status: "ready", complaint: data.complaint, error: null });
        }
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", complaint: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [complaintId, reloadKey]);

  useEffect(() => {
    if (state.complaint?.aiAnalysis?.status !== "PENDING") return;
    const timer = setInterval(() => setReloadKey((k) => k + 1), AI_ANALYSIS_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state.complaint?.aiAnalysis?.status]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  async function handleUpdateStatus(event) {
    event.preventDefault();
    setActionError(null);
    setIsSavingStatus(true);
    try {
      const { data } = await api.patch(`/complaints/${complaintId}/status`, {
        status: statusDraft ?? state.complaint.status,
        resolutionNotes: notesDraft,
      });
      setState({ status: "ready", complaint: data.complaint, error: null });
      setStatusDraft(null);
      toast.success("Complaint updated.");
    } catch (error) {
      setActionError(
        error.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsSavingStatus(false);
    }
  }

  async function handleRetryAi() {
    setActionError(null);
    setIsRetryingAi(true);
    try {
      const { data } = await api.post(`/complaints/${complaintId}/retry-analysis`);
      setState({ status: "ready", complaint: data.complaint, error: null });
    } catch (error) {
      setActionError(
        error.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsRetryingAi(false);
    }
  }

  if (state.status === "loading") {
    return <Loading fullPage label="Loading complaint…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this complaint"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { complaint } = state;
  const effectiveStatusDraft = statusDraft ?? complaint.status;

  // Sync notesDraft to the loaded complaint on first render / after a
  // successful save — a plain default-from-prop assignment rather than a
  // reset effect (this codebase avoids reset-on-dependency-change effects,
  // see PROGRESS.md's Customer Management notes on react-hooks/set-state-
  // in-effect); the textarea is uncontrolled-by-value only until the user
  // types, after which their edits take over via onChange below.
  const notesValue = notesDraft || complaint.resolutionNotes || "";

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" onClick={() => router.push("/complaints")}>
            ← Back to complaints
          </Button>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {complaint.customer.name ?? "Unknown customer"}
            </h1>
            <ComplaintStatusBadge status={complaint.status} />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Complaint
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm text-foreground">
              {complaint.description}
            </p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Customer phone</dt>
                <dd className="text-foreground">
                  {complaint.customer.phone || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Related order</dt>
                <dd className="text-foreground">
                  {complaint.order ? (
                    <Link
                      href={`/orders/${complaint.order.id}`}
                      className="hover:underline"
                    >
                      {complaint.order.orderNumber}
                    </Link>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Logged by</dt>
                <dd className="text-foreground">
                  {complaint.submittedBy.name ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Logged at</dt>
                <dd className="text-foreground">
                  {formatDateTime(complaint.createdAt)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Resolution
            </h2>
            <form onSubmit={handleUpdateStatus} className="mt-3 flex flex-col gap-4">
              <Select
                label="Status"
                value={effectiveStatusDraft}
                onChange={(e) => setStatusDraft(e.target.value)}
              >
                {Object.entries(COMPLAINT_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Textarea
                label="Resolution notes (optional)"
                value={notesValue}
                onChange={(e) => setNotesDraft(e.target.value)}
              />
              {actionError && (
                <p className="text-sm text-danger">{actionError}</p>
              )}
              <div>
                <Button type="submit" isLoading={isSavingStatus}>
                  Update status
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <AiAnalysisCard
            aiAnalysis={complaint.aiAnalysis}
            onRetry={handleRetryAi}
            isRetrying={isRetryingAi}
          />
        </div>
      </div>
    </PageContainer>
  );
}
