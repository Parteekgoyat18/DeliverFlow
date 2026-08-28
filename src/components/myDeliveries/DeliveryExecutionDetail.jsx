"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import api from "@/lib/axios";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { OrderStatusBadge } from "@/components/dashboard/StatusBadge";
import { DeliveryProgressSteps } from "@/components/myDeliveries/DeliveryProgressSteps";
import { OtpInput } from "@/components/myDeliveries/OtpInput";
import { ReportFailureModal } from "@/components/myDeliveries/ReportFailureModal";
import { ProofChecklist } from "@/components/proofOfDelivery/ProofChecklist";
import { SignaturePad } from "@/components/proofOfDelivery/SignaturePad";
import { PhotoCapture } from "@/components/proofOfDelivery/PhotoCapture";
import { GpsCaptureButton } from "@/components/proofOfDelivery/GpsCaptureButton";
import { Input } from "@/components/ui/Input";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/paymentMethod";
import { PAYMENT_STATUS_LABELS } from "@/lib/orderStatus";
import { OTP_LENGTH } from "@/lib/otp";
import { cn } from "@/lib/cn";

// Cash can only be collected once the executive has confirmed they're with
// the right customer — mirrors the backend gate in deliveryExecution
// .service.js's collectCodPayment (COD_COLLECTABLE_STATUSES).
const COD_COLLECTABLE_STATUSES = ["OTP_VERIFIED", "DELIVERED"];

// Mirrors deliveryExecution.service.js's ATTEMPTABLE_STATUSES — a failed
// delivery can only be reported while the executive is genuinely out with
// the order.
const ATTEMPTABLE_STATUSES = ["OUT_FOR_DELIVERY", "ARRIVED"];

const PROGRESS_STATUSES = [
  "ASSIGNED",
  "OUT_FOR_DELIVERY",
  "ARRIVED",
  "OTP_VERIFIED",
  "DELIVERED",
];

function PhoneIcon(props) {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 5a2 2 0 0 1 2-2h2.28a1 1 0 0 1 .95.68l1.2 3.6a1 1 0 0 1-.27 1.05L7.7 9.8a11.4 11.4 0 0 0 6.5 6.5l1.47-1.46a1 1 0 0 1 1.05-.27l3.6 1.2a1 1 0 0 1 .68.95V19a2 2 0 0 1-2 2h-1C9.16 21 3 14.84 3 7V5Z"
      />
    </svg>
  );
}

function NavigationIcon(props) {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      {...props}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m3 11 18-8-8 18-2-8-8-2Z" />
    </svg>
  );
}

function CheckCircleIcon(props) {
  return (
    <svg
      className="h-10 w-10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="m8.5 12.5 2.5 2.5 5-5" />
    </svg>
  );
}

function telHref(phone) {
  return phone ? `tel:${phone.replace(/\s+/g, "")}` : null;
}

function mapsHref(address) {
  if (!address) return null;
  if (address.latitude != null && address.longitude != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${address.latitude},${address.longitude}`;
  }
  const query = [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
  return query
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`
    : null;
}

export function DeliveryExecutionDetail({ orderId }) {
  const router = useRouter();
  const [state, setState] = useState({ status: "loading", order: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isActing, setIsActing] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpShake, setOtpShake] = useState(false);
  const [codAmount, setCodAmount] = useState("");
  const [pendingCodAmount, setPendingCodAmount] = useState(null);
  const [isReportFailureOpen, setIsReportFailureOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/delivery-executive/deliveries/${orderId}`)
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

  async function runAction(path, body) {
    setIsActing(true);
    setActionError(null);
    try {
      const { data } = await api.post(
        `/delivery-executive/deliveries/${orderId}/${path}`,
        body
      );
      setState({ status: "ready", order: data.order, error: null });
      setOtpCode("");
    } catch (error) {
      setActionError(error.message || "Something went wrong. Please try again.");
      if (path === "verify-otp") {
        setOtpShake(true);
        setTimeout(() => setOtpShake(false), 400);
      }
    } finally {
      setIsActing(false);
    }
  }

  // `amount` is the only field this ever sends — the order total itself
  // always comes from the backend's own Payment record (payment.service
  // .js's recordCodCollection), never from this input, so there is no way
  // for the executive to change it from here.
  function handleReported(updatedOrder) {
    setState({ status: "ready", order: updatedOrder, error: null });
    setIsReportFailureOpen(false);
  }

  async function handleCollectCod(amount) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      setActionError("Enter a valid amount");
      return;
    }
    await runAction("collect-cod", { collectedAmount: value });
  }

  // Real money-collection event — gate it behind an explicit confirm step in
  // addition to the amount input itself (which is only a soft gate).
  function openCollectCodConfirm() {
    const value = Number(codAmount || order.totalAmount);
    if (!Number.isFinite(value) || value < 0) {
      setActionError("Enter a valid amount");
      return;
    }
    setActionError(null);
    setPendingCodAmount(value);
  }

  function handleConfirmCollectCod() {
    const amount = pendingCodAmount;
    setPendingCodAmount(null);
    handleCollectCod(amount);
  }

  if (state.status === "loading") {
    return <Loading fullPage label="Loading delivery…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this delivery"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { order } = state;
  const showProgress = PROGRESS_STATUSES.includes(order.status);
  const telLink = telHref(order.customer?.phone);
  const navLink = mapsHref(order.deliveryAddress);

  return (
    <PageContainer className="max-w-lg">
      <Button variant="ghost" size="sm" onClick={() => router.push("/my-deliveries")}>
        ← Back to deliveries
      </Button>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {order.orderNumber}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Placed {formatDateTime(order.createdAt)}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {showProgress && (
        <Card className="mt-5 p-4">
          <DeliveryProgressSteps status={order.status} />
        </Card>
      )}

      {order.status === "CANCELLED" && (
        <div className="mt-5 rounded-lg border border-danger/20 bg-danger-bg p-4 text-sm text-danger">
          <p className="font-medium">This order was cancelled.</p>
          {order.cancelReason && <p className="mt-1">{order.cancelReason}</p>}
        </div>
      )}

      {order.status === "DELIVERY_ATTEMPTED" && (
        <div className="mt-5 rounded-lg border border-warning/20 bg-warning-bg p-4 text-sm text-warning">
          A delivery attempt was recorded for this order. Contact your manager for next
          steps.
        </div>
      )}

      <Card className="mt-4 p-4">
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
          Customer
        </h2>
        <p className="mt-1 text-lg font-medium text-foreground">
          {order.customer?.name ?? "—"}
        </p>
        <p className="text-sm text-muted">
          {order.customer?.phone ?? "No phone on file"}
        </p>
        {telLink && (
          <Button
            size="lg"
            className="mt-3 w-full"
            onClick={() => {
              window.location.href = telLink;
            }}
          >
            <PhoneIcon /> Call customer
          </Button>
        )}
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
          Delivery address
        </h2>
        <p className="mt-1 text-sm text-foreground">
          {order.deliveryAddress?.line1}
          {order.deliveryAddress?.line2 ? `, ${order.deliveryAddress.line2}` : ""}
        </p>
        <p className="text-sm text-foreground">
          {[
            order.deliveryAddress?.city,
            order.deliveryAddress?.state,
            order.deliveryAddress?.postalCode,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
        {order.deliveryAddress?.landmark && (
          <p className="mt-1 text-xs text-muted">
            Landmark: {order.deliveryAddress.landmark}
          </p>
        )}
        {navLink && (
          <Button
            variant="outline"
            size="lg"
            className="mt-3 w-full"
            onClick={() => window.open(navLink, "_blank", "noopener,noreferrer")}
          >
            <NavigationIcon /> Navigate
          </Button>
        )}
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
          Payment
        </h2>
        <p className="mt-1 text-2xl font-semibold text-foreground">
          {formatCurrency(order.totalAmount)}
        </p>
        <p className="text-sm text-muted">
          {order.payment
            ? (PAYMENT_METHOD_LABELS[order.payment.method] ?? order.payment.method)
            : "—"}
          {" · "}
          {order.payment
            ? (PAYMENT_STATUS_LABELS[order.payment.status] ?? order.payment.status)
            : "—"}
        </p>

        {order.payment?.method === "COD" &&
          order.payment.status !== "PAID" &&
          COD_COLLECTABLE_STATUSES.includes(order.status) && (
            <div className="mt-4 space-y-2 border-t border-border pt-4">
              <Input
                label="Cash collected"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder={String(order.totalAmount)}
                value={codAmount}
                onChange={(e) => setCodAmount(e.target.value)}
                disabled={isActing}
              />
              <Button
                size="lg"
                className="w-full"
                isLoading={isActing}
                onClick={openCollectCodConfirm}
              >
                Collect cash
              </Button>
            </div>
          )}

        {order.payment?.method === "COD" && order.payment.cod?.collectedAt && (
          <p className="mt-3 text-xs text-muted">
            Collected {formatCurrency(order.payment.cod.collectedAmount)} on{" "}
            {formatDateTime(order.payment.cod.collectedAt)}
          </p>
        )}
      </Card>

      {showProgress && (
        <div
          className={cn(
            "sticky bottom-0 mt-6 -mx-4 border-t border-border bg-card/95 p-4 backdrop-blur",
            "md:static md:mx-0 md:rounded-lg md:border"
          )}
        >
          {actionError && (
            <p className="mb-3 text-sm text-danger">{actionError}</p>
          )}

          {order.status === "ASSIGNED" && (
            <Button
              size="lg"
              className="w-full"
              isLoading={isActing}
              onClick={() => runAction("start")}
            >
              Start delivery
            </Button>
          )}

          {order.status === "OUT_FOR_DELIVERY" && (
            <Button
              size="lg"
              className="w-full"
              isLoading={isActing}
              onClick={() => runAction("arrived")}
            >
              Mark arrived
            </Button>
          )}

          {order.status === "ARRIVED" && (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Ask the customer for the {OTP_LENGTH}-digit code and enter it below.
              </p>
              <OtpInput
                value={otpCode}
                onChange={setOtpCode}
                shake={otpShake}
                error={Boolean(actionError)}
                disabled={isActing}
              />
              <Button
                size="lg"
                className="w-full"
                isLoading={isActing}
                disabled={otpCode.length !== OTP_LENGTH}
                onClick={() => runAction("verify-otp", { code: otpCode })}
              >
                Verify OTP
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                disabled={isActing}
                onClick={() => runAction("arrived")}
              >
                Resend code
              </Button>
            </div>
          )}

          {ATTEMPTABLE_STATUSES.includes(order.status) && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              disabled={isActing}
              onClick={() => setIsReportFailureOpen(true)}
            >
              Report failed delivery
            </Button>
          )}

          {order.status === "OTP_VERIFIED" && (
            <div className="space-y-4">
              <ProofChecklist proofOfDelivery={order.proofOfDelivery} compact />

              {!order.proofOfDelivery?.signatureCapturedAt && (
                <div>
                  <p className="mb-2 text-sm text-muted">
                    Have the customer sign below.
                  </p>
                  <SignaturePad
                    disabled={isActing}
                    onCapture={(imageDataUri) =>
                      runAction("proof/signature", { imageDataUri })
                    }
                  />
                </div>
              )}

              {!order.proofOfDelivery?.photoCapturedAt && (
                <PhotoCapture
                  disabled={isActing}
                  onCapture={(imageDataUri) => runAction("proof/photo", { imageDataUri })}
                />
              )}

              {!order.proofOfDelivery?.gps && (
                <GpsCaptureButton
                  disabled={isActing}
                  onCapture={(coords) => runAction("proof/gps", coords)}
                />
              )}

              <Button
                size="lg"
                className="w-full"
                isLoading={isActing}
                disabled={
                  !order.proofOfDelivery?.signatureCapturedAt ||
                  !order.proofOfDelivery?.photoCapturedAt ||
                  !order.proofOfDelivery?.gps
                }
                onClick={() => runAction("complete")}
              >
                Complete delivery
              </Button>
            </div>
          )}

          {order.status === "DELIVERED" && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center gap-2 py-2 text-center"
            >
              <CheckCircleIcon className="text-success" />
              <p className="font-medium text-success">
                Delivered
              </p>
              {order.proofOfDelivery?.completedAt && (
                <p className="text-xs text-muted">
                  {formatDateTime(order.proofOfDelivery.completedAt)}
                </p>
              )}
              <div className="w-full pt-2 text-left">
                <ProofChecklist proofOfDelivery={order.proofOfDelivery} compact />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/my-deliveries")}
              >
                Back to deliveries
              </Button>
            </motion.div>
          )}
        </div>
      )}

      <ReportFailureModal
        isOpen={isReportFailureOpen}
        onClose={() => setIsReportFailureOpen(false)}
        orderId={order.id}
        onReported={handleReported}
      />

      <ConfirmDialog
        isOpen={pendingCodAmount != null}
        onClose={() => setPendingCodAmount(null)}
        onConfirm={handleConfirmCollectCod}
        title="Confirm cash collection"
        description={`Confirm you've collected ${formatCurrency(
          pendingCodAmount ?? 0
        )} in cash from the customer.`}
        confirmLabel="Collect cash"
      />
    </PageContainer>
  );
}
