"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { PlatformUserStatusBadge } from "@/components/superAdmin/PlatformUserStatusBadge";
import { ROLE_LABELS } from "@/lib/superAdmin";
import { formatDateTime } from "@/lib/format";

export function UserDetail({ userId }) {
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [state, setState] = useState({ status: "loading", user: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get(`/super-admin/users/${userId}`)
      .then(({ data }) => {
        if (!ignore) setState({ status: "ready", user: data.user, error: null });
      })
      .catch((error) => {
        if (!ignore) setState({ status: "error", user: null, error });
      });
    return () => {
      ignore = true;
    };
  }, [userId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  function openModal() {
    setReason("");
    setSubmitError(null);
    setIsModalOpen(true);
  }

  async function handleConfirm() {
    const isActive = state.user.status === "ACTIVE";
    const nextStatus = isActive ? "DISABLED" : "ACTIVE";
    if (isActive && !reason.trim()) {
      setSubmitError("A reason is required when disabling an account.");
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const { data } = await api.patch(`/super-admin/users/${userId}/status`, {
        status: nextStatus,
        reason: reason.trim() || undefined,
      });
      setState((s) => ({ ...s, user: data.user }));
      toast.success(
        nextStatus === "DISABLED" ? "Account disabled." : "Account enabled."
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
    return <Loading fullPage label="Loading user…" />;
  }

  if (state.status === "error") {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this user"
          description={state.error?.message ?? "Please try again."}
          onRetry={retry}
        />
      </PageContainer>
    );
  }

  const { user } = state;
  const isActive = user.status === "ACTIVE";
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const isSelf = currentUser?.id === user.id;

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/super-admin/users")}
          >
            ← Back to users
          </Button>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {user.name}
            </h1>
            <PlatformUserStatusBadge status={user.status} />
          </div>
        </div>
        {!isSuperAdmin && !isSelf && (
          <Button variant={isActive ? "danger" : "primary"} onClick={openModal}>
            {isActive ? "Disable account" : "Enable account"}
          </Button>
        )}
      </div>

      {isSuperAdmin && (
        <p className="mb-6 text-xs text-muted">
          Super Admin accounts cannot be managed from this screen.
        </p>
      )}
      {isSelf && !isSuperAdmin && (
        <p className="mb-6 text-xs text-muted">
          You cannot change the status of your own account.
        </p>
      )}

      <Card className="max-w-lg p-5">
        <h2 className="text-sm font-semibold text-foreground">Details</h2>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="text-foreground">{user.email}</dd>
          </div>
          <div>
            <dt className="text-muted">Phone</dt>
            <dd className="text-foreground">{user.phone || "—"}</dd>
          </div>
          <div>
            <dt className="text-muted">Role</dt>
            <dd>
              <Badge variant="neutral">{ROLE_LABELS[user.role] ?? user.role}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Business</dt>
            <dd className="text-foreground">
              {user.business ? (
                <Link
                  href={`/super-admin/businesses/${user.business.id}`}
                  className="hover:underline"
                >
                  {user.business.name}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Last login</dt>
            <dd className="text-foreground">
              {formatDateTime(user.lastLoginAt)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Joined</dt>
            <dd className="text-foreground">
              {formatDateTime(user.createdAt)}
            </dd>
          </div>
        </dl>
      </Card>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={isActive ? "Disable this account?" : "Enable this account?"}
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
              {isActive ? "Disable" : "Enable"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {isActive
              ? `${user.name} will immediately lose access — any active session is signed out on their next request.`
              : `${user.name} will be able to sign in again.`}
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
