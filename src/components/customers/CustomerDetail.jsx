"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CustomerStatusBadge } from "@/components/customers/CustomerStatusBadge";
import { CustomerFormModal } from "@/components/customers/CustomerFormModal";
import { CustomerOrderHistory } from "@/components/customers/CustomerOrderHistory";
import { formatDateTime } from "@/lib/format";

export function CustomerDetail({ customerId }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ status: "loading", customer: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [toggleError, setToggleError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/customers/${customerId}`)
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", customer: data.customer, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", customer: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [customerId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function handleSaved(customer) {
    setIsFormOpen(false);
    setState({ status: "ready", customer, error: null });
    toast.success("Customer updated.");
  }

  function openConfirm() {
    setToggleError(null);
    setIsConfirmOpen(true);
  }

  async function handleToggleStatus() {
    setIsTogglingStatus(true);
    setToggleError(null);
    try {
      const nextStatus = state.customer.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      const { data } = await api.patch(`/customers/${customerId}/status`, {
        status: nextStatus,
      });
      setState({ status: "ready", customer: data.customer, error: null });
      toast.success(
        nextStatus === "INACTIVE" ? "Customer deactivated." : "Customer reactivated."
      );
      setIsConfirmOpen(false);
    } catch (error) {
      setToggleError(
        error.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsTogglingStatus(false);
    }
  }

  if (state.status === "loading") {
    return <Loading fullPage label="Loading customer…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this customer"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { customer } = state;
  const isActive = customer.status === "ACTIVE";

  return (
    <PageContainer>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" onClick={() => router.push("/customers")}>
            ← Back to customers
          </Button>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
              {customer.name}
            </h1>
            <CustomerStatusBadge status={customer.status} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setIsFormOpen(true)}>
            Edit customer
          </Button>
          <Button variant={isActive ? "danger" : "primary"} onClick={openConfirm}>
            {isActive ? "Deactivate" : "Reactivate"}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 sm:p-6 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">Details</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-muted">Phone</dt>
              <dd className="mt-0.5 text-foreground">{customer.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="mt-0.5 text-foreground">{customer.email || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Notes</dt>
              <dd className="mt-0.5 whitespace-pre-wrap text-foreground">
                {customer.notes || "—"}
              </dd>
            </div>
            <div className="border-t border-border/70 pt-4">
              <dt className="text-xs text-muted">Customer since</dt>
              <dd className="mt-0.5 text-foreground">{formatDateTime(customer.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Last updated</dt>
              <dd className="mt-0.5 text-foreground">{formatDateTime(customer.updatedAt)}</dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 sm:p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold text-foreground">Addresses</h2>
          {customer.addresses.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No saved addresses.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {customer.addresses.map((address, index) => (
                <div
                  key={index}
                  className="rounded-lg border border-border p-3.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {address.label || "Address"}
                    </span>
                    {address.isDefault && <Badge variant="olive">Default</Badge>}
                  </div>
                  <p className="mt-1.5 text-muted">
                    {address.line1}
                    {address.line2 ? `, ${address.line2}` : ""}
                    <br />
                    {[address.city, address.state, address.postalCode]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  {address.latitude != null && address.longitude != null && (
                    <p className="mt-1.5 text-xs text-muted/80">
                      {address.latitude.toFixed(5)}, {address.longitude.toFixed(5)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Order history</h2>
        <CustomerOrderHistory customerId={customerId} />
      </div>

      <CustomerFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        customer={customer}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleToggleStatus}
        title={isActive ? "Deactivate customer?" : "Reactivate customer?"}
        description={
          toggleError ? (
            <span role="alert" className="text-danger">
              {toggleError}
            </span>
          ) : isActive ? (
            `${customer.name} will be marked inactive. You can reactivate them at any time.`
          ) : (
            `${customer.name} will be marked active again.`
          )
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        confirmVariant={isActive ? "danger" : "primary"}
        isLoading={isTogglingStatus}
      />
    </PageContainer>
  );
}
