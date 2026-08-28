"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { BusinessStatusBadge } from "@/components/superAdmin/BusinessStatusBadge";
import { formatCurrency, formatDateTime } from "@/lib/format";

function StatTile({ label, value }) {
  return (
    <div className="rounded-md border border-border p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}

export function BusinessDetail({ businessId }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({
    status: "loading",
    business: null,
    stats: null,
    error: null,
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/super-admin/businesses/${businessId}`)
      .then(({ data }) => {
        if (!ignore) {
          setState({
            status: "ready",
            business: data.business,
            stats: data.stats,
            error: null,
          });
        }
      })
      .catch((error) => {
        if (!ignore) setState((s) => ({ ...s, status: "error", error }));
      });
    return () => {
      ignore = true;
    };
  }, [businessId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function openModal() {
    setReason("");
    setSubmitError(null);
    setIsModalOpen(true);
  }

  async function handleConfirm() {
    const isActive = state.business.status === "ACTIVE";
    const nextStatus = isActive ? "SUSPENDED" : "ACTIVE";
    if (isActive && !reason.trim()) {
      setSubmitError("A reason is required when suspending a business.");
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const { data } = await api.patch(`/super-admin/businesses/${businessId}/status`, {
        status: nextStatus,
        reason: reason.trim() || undefined,
      });
      setState((s) => ({ ...s, business: data.business }));
      toast.success(
        nextStatus === "SUSPENDED" ? "Business suspended." : "Business activated."
      );
      setIsModalOpen(false);
    } catch (error) {
      setSubmitError(
        error.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (state.status === "loading") {
    return <Loading fullPage label="Loading business…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this business"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { business, stats } = state;
  const isActive = business.status === "ACTIVE";

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/super-admin/businesses")}
          >
            ← Back to businesses
          </Button>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {business.name}
            </h1>
            <BusinessStatusBadge status={business.status} />
          </div>
        </div>
        <Button variant={isActive ? "danger" : "primary"} onClick={openModal}>
          {isActive ? "Suspend business" : "Activate business"}
        </Button>
      </div>

      <p className="mb-6 text-xs text-muted">
        This is a read-only view of the business&apos;s profile and statistics — Super
        Admin can only activate or suspend a business here, never edit its operational
        data (settings, orders, customers, staff).
      </p>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Profile
          </h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-muted">Slug</dt>
              <dd className="text-foreground">{business.slug}</dd>
            </div>
            <div>
              <dt className="text-muted">Type</dt>
              <dd className="text-foreground">{business.businessType}</dd>
            </div>
            <div>
              <dt className="text-muted">Contact email</dt>
              <dd className="text-foreground">
                {business.contactEmail || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Contact phone</dt>
              <dd className="text-foreground">
                {business.contactPhone || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Address</dt>
              <dd className="text-foreground">
                {business.address
                  ? [business.address.line1, business.address.city]
                      .filter(Boolean)
                      .join(", ")
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Registered</dt>
              <dd className="text-foreground">
                {formatDateTime(business.createdAt)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-foreground">
            Statistics
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile label="Owners" value={stats.ownerCount} />
            <StatTile label="Managers" value={stats.managerCount} />
            <StatTile label="Delivery executives" value={stats.executiveCount} />
            <StatTile label="Customers" value={stats.customerCount} />
            <StatTile label="Total orders" value={stats.totalOrders} />
            <StatTile label="Delivered orders" value={stats.deliveredOrders} />
            <StatTile
              label="Revenue collected"
              value={formatCurrency(stats.totalRevenue)}
            />
          </div>
        </Card>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={isActive ? "Suspend business?" : "Activate business?"}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant={isActive ? "danger" : "primary"}
              onClick={handleConfirm}
              isLoading={isSubmitting}
            >
              {isActive ? "Suspend" : "Activate"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {isActive
              ? `${business.name}'s Owner, Managers, and Delivery Executives will immediately lose access. This does not affect their stored data.`
              : `${business.name}'s users will regain access immediately.`}
          </p>
          <Textarea
            label={isActive ? "Reason (required)" : "Reason (optional)"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Recorded in the platform audit log…"
          />
          {submitError && (
            <p className="text-sm text-danger">{submitError}</p>
          )}
        </div>
      </Modal>
    </PageContainer>
  );
}
