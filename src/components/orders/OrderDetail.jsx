"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { OrderStatusTimeline } from "@/components/orders/OrderStatusTimeline";
import { AssignmentModal } from "@/components/assignments/AssignmentModal";
import { RetryDeliveryModal } from "@/components/orders/RetryDeliveryModal";
import { ProofChecklist } from "@/components/proofOfDelivery/ProofChecklist";
import { ProofCorrectionModal } from "@/components/proofOfDelivery/ProofCorrectionModal";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  PAYMENT_STATUS_VALUES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orderStatus";
import { PAYMENT_METHOD_LABELS } from "@/lib/paymentMethod";
import {
  PAYMENT_TRANSACTION_TYPE_LABELS,
  PAYMENT_TRANSACTION_TYPE_BADGE_VARIANTS,
} from "@/lib/paymentTransaction";
import { DELIVERY_ATTEMPT_REASON_LABELS } from "@/lib/deliveryAttempt";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { openRazorpayCheckout } from "@/lib/razorpayCheckout";

export function OrderDetail({ orderId }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ status: "loading", order: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isRetryOpen, setIsRetryOpen] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [pendingPaymentStatus, setPendingPaymentStatus] = useState(null);
  const [isChangingPayment, setIsChangingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [isPayingOnline, setIsPayingOnline] = useState(false);
  const [onlinePaymentError, setOnlinePaymentError] = useState(null);
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/orders/${orderId}`)
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", order: data.order, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", order: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [orderId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function openStatusConfirm(toStatus) {
    setStatusError(null);
    setStatusNote("");
    setPendingStatus(toStatus);
  }

  async function handleConfirmStatus() {
    setIsChangingStatus(true);
    setStatusError(null);
    try {
      const { data } = await api.post(`/orders/${orderId}/status`, {
        toStatus: pendingStatus,
        expectedStatus: state.order.status,
        note: statusNote || undefined,
      });
      setState({ status: "ready", order: data.order, error: null });
      toast.success(
        `Status updated to ${ORDER_STATUS_LABELS[data.order.status] ?? data.order.status}.`
      );
      setPendingStatus(null);
    } catch (error) {
      setStatusError(
        error.code === "NETWORK_ERROR"
          ? "Network error — please check your connection and try again."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsChangingStatus(false);
    }
  }

  function handleCorrected(updatedOrder) {
    setState({ status: "ready", order: updatedOrder, error: null });
    toast.success("Proof of delivery correction saved.");
  }

  function handleAssigned(updatedOrder) {
    setState({ status: "ready", order: updatedOrder, error: null });
    setIsAssignOpen(false);
    toast.success(
      updatedOrder.deliveryStaff
        ? `Assigned to ${updatedOrder.deliveryStaff.name}.`
        : "Delivery executive assigned."
    );
  }

  function handleRetried(updatedOrder) {
    setState({ status: "ready", order: updatedOrder, error: null });
    setIsRetryOpen(false);
    toast.success("Delivery scheduled for retry.");
  }

  function openPaymentStatusConfirm(event) {
    setPaymentError(null);
    setPendingPaymentStatus(event.target.value);
  }

  async function handleConfirmPaymentStatus() {
    setIsChangingPayment(true);
    setPaymentError(null);
    try {
      const { data } = await api.patch(`/orders/${orderId}/payment`, {
        status: pendingPaymentStatus,
      });
      setState({ status: "ready", order: data.order, error: null });
      toast.success("Payment status updated.");
      setPendingPaymentStatus(null);
    } catch (error) {
      setPaymentError(error.message || "Couldn't update payment status.");
    } finally {
      setIsChangingPayment(false);
    }
  }

  // Backend verification only — this handler's job is to relay whatever
  // Razorpay's own servers signed to POST /payment/online/verify, never to
  // decide "paid" itself (payment.service.js's verifyOnlinePayment is the
  // actual authority). A dismissed/failed checkout resolves with `null`
  // (see lib/razorpayCheckout.js) and is reported as "cancelled", not an
  // error — the customer can simply retry.
  async function handlePayOnline() {
    setIsPayingOnline(true);
    setOnlinePaymentError(null);
    try {
      const { data: initiateData } = await api.post(
        `/orders/${orderId}/payment/online/initiate`
      );
      const { checkout } = initiateData;

      const result = await openRazorpayCheckout({
        keyId: checkout.keyId,
        gatewayOrderId: checkout.gatewayOrderId,
        amount: checkout.amount,
        currency: checkout.currency,
        orderNumber: checkout.orderNumber,
        customerName: state.order.customer?.name,
        customerEmail: state.order.customer?.email,
        customerPhone: state.order.customer?.phone,
      });

      if (!result) {
        await api.post(`/orders/${orderId}/payment/online/cancel`).catch(() => {});
        setOnlinePaymentError("Payment was not completed.");
        return;
      }

      const { data: verifyData } = await api.post(
        `/orders/${orderId}/payment/online/verify`,
        result
      );
      setState({ status: "ready", order: verifyData.order, error: null });
      toast.success("Payment verified and marked as paid.");
    } catch (error) {
      setOnlinePaymentError(error.message || "Payment failed. Please try again.");
    } finally {
      setIsPayingOnline(false);
    }
  }

  if (state.status === "loading") {
    return <Loading fullPage label="Loading order…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this order"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { order } = state;
  // ASSIGNED requires picking a specific eligible executive (Delivery
  // Assignment's hard requirement, enforced by the backend), so it's routed
  // through the Assign/Reassign button + AssignmentModal below instead of
  // the generic "Mark <status>" buttons that just flip status with a note.
  // From DELIVERY_ATTEMPTED, OUT_FOR_DELIVERY is also excluded — the Retry
  // delivery button (below) covers that same move properly (through
  // ASSIGNED, with an executive picker), so a bare status flip button here
  // would just be a confusing duplicate of it.
  const canAssign = order.status === "PENDING";
  const canReassign = order.status === "ASSIGNED";
  const canRetry = order.status === "DELIVERY_ATTEMPTED";
  const nextStatuses = (ORDER_STATUS_TRANSITIONS[order.status] ?? []).filter(
    (status) => status !== "ASSIGNED" && !(canRetry && status === "OUT_FOR_DELIVERY")
  );

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" onClick={() => router.push("/orders")}>
            ← Back to orders
          </Button>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {order.orderNumber}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            Placed {formatDateTime(order.createdAt)}
          </p>
        </div>
        {(canAssign || canReassign || canRetry || nextStatuses.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {canAssign && (
              <Button onClick={() => setIsAssignOpen(true)}>
                Assign delivery executive
              </Button>
            )}
            {canReassign && (
              <Button variant="outline" onClick={() => setIsAssignOpen(true)}>
                Reassign
              </Button>
            )}
            {canRetry && (
              <Button onClick={() => setIsRetryOpen(true)}>Retry delivery</Button>
            )}
            {nextStatuses.map((toStatus) => (
              <Button
                key={toStatus}
                variant={toStatus === "CANCELLED" ? "danger" : "outline"}
                onClick={() => openStatusConfirm(toStatus)}
              >
                Mark {ORDER_STATUS_LABELS[toStatus]}
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Customer
          </h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-muted">Name</dt>
              <dd className="text-foreground">
                {order.customer?.name ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Phone</dt>
              <dd className="text-foreground">
                {order.customer?.phone ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Email</dt>
              <dd className="text-foreground">
                {order.customer?.email || "—"}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Delivery address
          </h2>
          {order.deliveryAddress ? (
            <div className="mt-3 text-sm text-foreground">
              <p>
                {order.deliveryAddress.line1}
                {order.deliveryAddress.line2 ? `, ${order.deliveryAddress.line2}` : ""}
              </p>
              <p>
                {[
                  order.deliveryAddress.city,
                  order.deliveryAddress.state,
                  order.deliveryAddress.postalCode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {order.deliveryAddress.landmark && (
                <p className="mt-1 text-muted">
                  Landmark: {order.deliveryAddress.landmark}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">
              No address recorded.
            </p>
          )}
        </Card>

        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Delivery executive
          </h2>
          {order.deliveryStaff ? (
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-muted">Name</dt>
                <dd className="text-foreground">
                  {order.deliveryStaff.name}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Phone</dt>
                <dd className="text-foreground">
                  {order.deliveryStaff.phone ?? "—"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted">
              Not assigned yet.
            </p>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-foreground">Items</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 text-right font-medium">Qty</th>
                  <th className="py-2 text-right font-medium">Unit price</th>
                  <th className="py-2 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {order.items.map((item, index) => (
                  <tr key={index} className="text-foreground">
                    <td className="py-2">
                      {item.name}
                      {item.notes && (
                        <p className="text-xs text-muted">
                          {item.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-2 text-right">{item.quantity}</td>
                    <td className="py-2 text-right">{formatCurrency(item.unitPrice)}</td>
                    <td className="py-2 text-right">{formatCurrency(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
            <div className="flex justify-between text-muted">
              <dt>Subtotal</dt>
              <dd>{formatCurrency(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between text-muted">
              <dt>Delivery fee</dt>
              <dd>{formatCurrency(order.deliveryFee)}</dd>
            </div>
            <div className="flex justify-between text-muted">
              <dt>Discount</dt>
              <dd>-{formatCurrency(order.discount)}</dd>
            </div>
            <div className="flex justify-between font-semibold text-foreground">
              <dt>Total</dt>
              <dd>{formatCurrency(order.totalAmount)}</dd>
            </div>
          </dl>
          {order.notes && (
            <div className="mt-4">
              <h3 className="text-xs font-medium tracking-wide text-muted uppercase">
                Notes
              </h3>
              <p className="mt-1 text-sm whitespace-pre-wrap text-foreground">
                {order.notes}
              </p>
            </div>
          )}
        </Card>

        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Payment
          </h2>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-muted">Method</dt>
              <dd className="text-foreground">
                {order.payment
                  ? (PAYMENT_METHOD_LABELS[order.payment.method] ?? order.payment.method)
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Amount</dt>
              <dd className="text-foreground">
                {order.payment ? formatCurrency(order.payment.amount) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Status</dt>
              <dd className="mt-1">
                <select
                  className="h-9 rounded-md border border-border bg-card px-2 text-sm text-foreground"
                  value={order.payment?.status ?? "PENDING"}
                  onChange={openPaymentStatusConfirm}
                  disabled={isChangingPayment || !order.payment}
                  aria-label="Update payment status"
                >
                  {PAYMENT_STATUS_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {PAYMENT_STATUS_LABELS[value]}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
            {order.payment?.paidAt && (
              <div>
                <dt className="text-muted">Paid at</dt>
                <dd className="text-foreground">
                  {formatDateTime(order.payment.paidAt)}
                </dd>
              </div>
            )}

            {order.payment?.method === "ONLINE" && order.payment.status !== "PAID" && (
              <div>
                <Button
                  size="sm"
                  className="w-full"
                  isLoading={isPayingOnline}
                  onClick={handlePayOnline}
                >
                  Collect payment online
                </Button>
                {onlinePaymentError && (
                  <p role="alert" className="mt-1 text-xs text-danger">
                    {onlinePaymentError}
                  </p>
                )}
              </div>
            )}

            {order.payment?.method === "ONLINE" && order.payment.gatewayTransactionId && (
              <div>
                <dt className="text-muted">Gateway reference</dt>
                <dd className="font-mono text-xs text-foreground">
                  {order.payment.gatewayTransactionId}
                </dd>
              </div>
            )}

            {order.payment?.method === "COD" && order.payment.cod && (
              <>
                <div>
                  <dt className="text-muted">Collected amount</dt>
                  <dd className="text-foreground">
                    {order.payment.cod.collectedAmount != null
                      ? formatCurrency(order.payment.cod.collectedAmount)
                      : "—"}
                    {order.payment.cod.collectedAmount != null &&
                      order.payment.cod.collectedAmount !==
                        order.payment.cod.expectedAmount && (
                        <span className="ml-1 text-xs text-warning">
                          (expected {formatCurrency(order.payment.cod.expectedAmount)})
                        </span>
                      )}
                  </dd>
                </div>
                {order.payment.cod.collectedByName && (
                  <div>
                    <dt className="text-muted">Collected by</dt>
                    <dd className="text-foreground">
                      {order.payment.cod.collectedByName}
                    </dd>
                  </div>
                )}
              </>
            )}
          </dl>

          {order.payment?.transactions?.length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <h3 className="text-xs font-medium tracking-wide text-muted uppercase">
                Transaction log
              </h3>
              <ul className="mt-2 space-y-2 text-xs">
                {order.payment.transactions.map((t, index) => (
                  <li key={index} className="flex items-start justify-between gap-2">
                    <div>
                      <Badge
                        variant={
                          PAYMENT_TRANSACTION_TYPE_BADGE_VARIANTS[t.type] ?? "neutral"
                        }
                      >
                        {PAYMENT_TRANSACTION_TYPE_LABELS[t.type] ?? t.type}
                      </Badge>
                      {t.note && (
                        <p className="mt-1 text-muted">{t.note}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-muted">
                      {formatDateTime(t.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-foreground">
            Delivery attempts
          </h2>
          {order.delivery?.scheduledRetryAt && (
            <p className="mt-2 rounded-md bg-info-bg px-2.5 py-1.5 text-xs text-info">
              Retry scheduled for {formatDateTime(order.delivery.scheduledRetryAt)}
            </p>
          )}
          {order.deliveryAttempts.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              No delivery attempts recorded yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-3 text-sm">
              {order.deliveryAttempts.map((attempt) => (
                <li
                  key={attempt.attemptNumber}
                  className="rounded-md border border-border p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">
                      Attempt {attempt.attemptNumber}
                    </span>
                    <Badge variant="warning">
                      {DELIVERY_ATTEMPT_REASON_LABELS[attempt.reason] ?? attempt.reason}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {formatDateTime(attempt.attemptedAt)} ·{" "}
                    {attempt.deliveryExecutiveName}
                  </p>
                  {attempt.notes && (
                    <p className="mt-1 text-muted">
                      {attempt.notes}
                    </p>
                  )}
                  {(attempt.location || attempt.evidencePhotoUrl) && (
                    <div className="mt-2 flex items-center gap-3">
                      {attempt.location && (
                        <a
                          href={`https://www.google.com/maps?q=${attempt.location.latitude},${attempt.location.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-muted underline"
                        >
                          View location
                        </a>
                      )}
                      {attempt.evidencePhotoUrl && (
                        <a
                          href={attempt.evidencePhotoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-muted underline"
                        >
                          View evidence photo
                        </a>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {order.proofOfDelivery && (
          <Card className="p-5 lg:col-span-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Proof of delivery
              </h2>
              {order.status === "DELIVERED" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCorrectionOpen(true)}
                >
                  Correct
                </Button>
              )}
            </div>

            <div className="mt-3">
              <ProofChecklist proofOfDelivery={order.proofOfDelivery} />
            </div>

            {order.proofOfDelivery.completedAt && (
              <p className="mt-3 text-sm text-muted">
                Completed {formatDateTime(order.proofOfDelivery.completedAt)}
              </p>
            )}

            {(order.proofOfDelivery.photoUrl || order.proofOfDelivery.signatureUrl) && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {order.proofOfDelivery.photoUrl && (
                  <a
                    href={order.proofOfDelivery.photoUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URL, not a next/image-eligible static asset */}
                    <img
                      src={order.proofOfDelivery.photoUrl}
                      alt="Delivery photo"
                      className="h-24 w-full rounded-md border border-border object-cover"
                    />
                    <p className="mt-1 text-xs text-muted underline">
                      View full photo
                    </p>
                  </a>
                )}
                {order.proofOfDelivery.signatureUrl && (
                  <a
                    href={order.proofOfDelivery.signatureUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URL, not a next/image-eligible static asset */}
                    <img
                      src={order.proofOfDelivery.signatureUrl}
                      alt="Customer signature"
                      className="h-24 w-full rounded-md border border-border bg-card object-contain"
                    />
                    <p className="mt-1 text-xs text-muted underline">
                      View full signature
                    </p>
                  </a>
                )}
              </div>
            )}

            {order.proofOfDelivery.gps && (
              <dl className="mt-4 space-y-1 text-sm">
                <dt className="text-muted">GPS location</dt>
                <dd className="text-foreground">
                  {order.proofOfDelivery.gps.latitude.toFixed(5)},{" "}
                  {order.proofOfDelivery.gps.longitude.toFixed(5)}
                  {order.proofOfDelivery.gps.accuracyMeters != null &&
                    ` (±${Math.round(order.proofOfDelivery.gps.accuracyMeters)}m)`}
                </dd>
                <a
                  href={`https://www.google.com/maps?q=${order.proofOfDelivery.gps.latitude},${order.proofOfDelivery.gps.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs text-muted underline"
                >
                  View on map
                </a>
              </dl>
            )}

            {order.proofOfDelivery.corrections?.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <h3 className="text-xs font-medium tracking-wide text-muted uppercase">
                  Corrections
                </h3>
                <ul className="mt-2 space-y-2 text-xs">
                  {order.proofOfDelivery.corrections.map((correction, index) => (
                    <li key={index} className="text-muted">
                      <span className="font-medium text-foreground">
                        {correction.field}
                      </span>{" "}
                      by {correction.correctedBy} —{" "}
                      {formatDateTime(correction.correctedAt)}
                      <p className="mt-0.5">{correction.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}

        <Card
          className={`p-5 ${order.proofOfDelivery ? "lg:col-span-1" : "lg:col-span-2"}`}
        >
          <h2 className="text-sm font-semibold text-foreground">
            Status timeline
          </h2>
          <div className="mt-4">
            <OrderStatusTimeline events={order.statusHistory} />
          </div>
        </Card>
      </div>

      <Modal
        isOpen={Boolean(pendingStatus)}
        onClose={() => setPendingStatus(null)}
        title={
          pendingStatus ? `Mark order as ${ORDER_STATUS_LABELS[pendingStatus]}?` : ""
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPendingStatus(null)}
              disabled={isChangingStatus}
            >
              Cancel
            </Button>
            <Button
              variant={pendingStatus === "CANCELLED" ? "danger" : "primary"}
              onClick={handleConfirmStatus}
              isLoading={isChangingStatus}
            >
              Mark {pendingStatus ? ORDER_STATUS_LABELS[pendingStatus] : ""}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            The order&rsquo;s status will change to{" "}
            {pendingStatus ? ORDER_STATUS_LABELS[pendingStatus] : ""}.
          </p>
          <Textarea
            label="Note (optional)"
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            placeholder={
              pendingStatus === "CANCELLED" ? "Reason for cancellation…" : undefined
            }
          />
          {statusError && (
            <p role="alert" className="text-sm text-danger">
              {statusError}
            </p>
          )}
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(pendingPaymentStatus)}
        onClose={() => setPendingPaymentStatus(null)}
        title={
          pendingPaymentStatus
            ? `Mark payment as ${PAYMENT_STATUS_LABELS[pendingPaymentStatus]}?`
            : ""
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPendingPaymentStatus(null)}
              disabled={isChangingPayment}
            >
              Cancel
            </Button>
            <Button onClick={handleConfirmPaymentStatus} isLoading={isChangingPayment}>
              Mark {pendingPaymentStatus ? PAYMENT_STATUS_LABELS[pendingPaymentStatus] : ""}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            The payment status will change to{" "}
            {pendingPaymentStatus ? PAYMENT_STATUS_LABELS[pendingPaymentStatus] : ""}.
          </p>
          {paymentError && (
            <p role="alert" className="text-sm text-danger">
              {paymentError}
            </p>
          )}
        </div>
      </Modal>

      <AssignmentModal
        isOpen={isAssignOpen}
        onClose={() => setIsAssignOpen(false)}
        order={{
          id: order.id,
          orderNumber: order.orderNumber,
          currentDeliveryStaffId: order.deliveryStaff?.id ?? null,
        }}
        onAssigned={handleAssigned}
      />

      <RetryDeliveryModal
        isOpen={isRetryOpen}
        onClose={() => setIsRetryOpen(false)}
        order={{
          id: order.id,
          orderNumber: order.orderNumber,
          currentDeliveryStaffId: order.deliveryStaff?.id ?? null,
        }}
        onRetried={handleRetried}
      />

      {order.proofOfDelivery && (
        <ProofCorrectionModal
          isOpen={isCorrectionOpen}
          onClose={() => setIsCorrectionOpen(false)}
          orderId={order.id}
          onCorrected={handleCorrected}
        />
      )}
    </PageContainer>
  );
}
