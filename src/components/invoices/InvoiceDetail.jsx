"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  InvoiceStatusBadge,
  PaymentStatusBadge,
} from "@/components/dashboard/StatusBadge";
import { PAYMENT_METHOD_LABELS } from "@/lib/paymentMethod";
import { formatCurrency, formatDateTime } from "@/lib/format";

function AddressBlock({ address }) {
  if (!address) return <span>—</span>;
  const lines = [address.line1, address.line2, address.landmark]
    .filter(Boolean)
    .join(", ");
  const cityLine = [address.city, address.state, address.postalCode]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      <p>{lines || "—"}</p>
      {cityLine && <p>{cityLine}</p>}
    </>
  );
}

/**
 * Shared invoice detail view for both the Business Owner/Manager and
 * Customer portal — the two audiences see the same shape of document
 * (business/customer/order/items/totals/payment), just scoped to different
 * data by `apiBasePath`. `showCustomer` hides the "Bill to" card for the
 * customer's own view, where it would just repeat their own details back at
 * them.
 */
export function InvoiceDetail({
  invoiceId,
  apiBasePath,
  backHref,
  backLabel,
  showCustomer = true,
}) {
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", invoice: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get(`${apiBasePath}/${invoiceId}`)
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", invoice: data.invoice, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", invoice: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [apiBasePath, invoiceId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  if (state.status === "loading") {
    return <Loading fullPage label="Loading invoice…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this invoice"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { invoice } = state;

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" onClick={() => router.push(backHref)}>
            ← {backLabel}
          </Button>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {invoice.invoiceNumber}
            </h1>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            window.open(
              `/api/v1${apiBasePath}/${invoiceId}/download`,
              "_blank",
              "noopener,noreferrer"
            )
          }
        >
          Download
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="grid gap-6 p-5 sm:grid-cols-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                From
              </h2>
              <p className="mt-2 text-sm font-medium text-foreground">
                {invoice.business?.name ?? "—"}
              </p>
              <div className="mt-1 text-sm text-muted">
                <AddressBlock address={invoice.business?.address} />
              </div>
              {invoice.business?.contactPhone && (
                <p className="mt-1 text-sm text-muted">
                  {invoice.business.contactPhone}
                </p>
              )}
            </div>

            {showCustomer && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Bill to
                </h2>
                <p className="mt-2 text-sm font-medium text-foreground">
                  {invoice.customer?.name ?? "—"}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {invoice.customer?.phone ?? "—"}
                </p>
                {invoice.customer?.email && (
                  <p className="text-sm text-muted">
                    {invoice.customer.email}
                  </p>
                )}
              </div>
            )}

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Delivery address
              </h2>
              <div className="mt-2 text-sm text-muted">
                <AddressBlock address={invoice.deliveryAddress} />
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Order
              </h2>
              <p className="mt-2 text-sm text-foreground">
                {invoice.order ? (
                  <Link href={`/orders/${invoice.order.id}`} className="hover:underline">
                    {invoice.order.orderNumber}
                  </Link>
                ) : (
                  "—"
                )}
              </p>
              <p className="mt-1 text-sm text-muted">
                Ordered {formatDateTime(invoice.order?.orderDate)}
              </p>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Item</th>
                    <th className="px-4 py-3 text-right font-medium">Qty</th>
                    <th className="px-4 py-3 text-right font-medium">Unit price</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoice.items.map((item, index) => (
                    <tr key={index} className="text-foreground">
                      <td className="px-4 py-3">{item.name}</td>
                      <td className="px-4 py-3 text-right">{item.quantity}</td>
                      <td className="px-4 py-3 text-right">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatCurrency(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-1">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Summary
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="text-foreground">
                  {formatCurrency(invoice.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Delivery fee</dt>
                <dd className="text-foreground">
                  {formatCurrency(invoice.deliveryFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Discount</dt>
                <dd className="text-foreground">
                  -{formatCurrency(invoice.discountAmount)}
                </dd>
              </div>
              {invoice.taxAmount > 0 && (
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Tax</dt>
                  <dd className="text-foreground">
                    {formatCurrency(invoice.taxAmount)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                <dt>Total</dt>
                <dd>{formatCurrency(invoice.totalAmount)}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Payment
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Method</dt>
                <dd className="text-foreground">
                  {PAYMENT_METHOD_LABELS[invoice.payment?.method] ??
                    invoice.payment?.method ??
                    "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Status</dt>
                <dd>
                  {invoice.payment?.status ? (
                    <PaymentStatusBadge status={invoice.payment.status} />
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Paid at</dt>
                <dd className="text-foreground">
                  {formatDateTime(invoice.payment?.paidAt)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Issued</dt>
                <dd className="text-foreground">
                  {formatDateTime(invoice.issuedAt ?? invoice.createdAt)}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
